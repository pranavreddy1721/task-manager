// These tests mock the models, so they run without a database.
// They check the request-level protections: validation, headers, CORS, rate limiting.
process.env.JWT_SECRET = "test_secret_key_for_jest_that_is_long_enough";

jest.mock("../models/User", () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  SALT_ROUNDS: 4,
}));
jest.mock("../models/Task", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
}));

const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Task = require("../models/Task");
const app = require("../app");

const userId = "64b0c0ffee0c0ffee0c0ffee";
const bearer = (overrides = {}) =>
  `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "1h", ...overrides })}`;

beforeEach(() => {
  jest.clearAllMocks();
  User.findById.mockResolvedValue({ _id: userId, name: "Tester", email: "t@example.com" });
});

describe("hardening", () => {
  it("sends security headers and hides the framework", async () => {
    const res = await request(app).get("/");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("only allows known origins through CORS", async () => {
    const evil = await request(app).get("/").set("Origin", "https://evil.example");
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();

    const local = await request(app).get("/").set("Origin", "http://localhost:5500");
    expect(local.headers["access-control-allow-origin"]).toBe("http://localhost:5500");
  });

  it("answers broken JSON with 400 and unknown routes with 404", async () => {
    const bad = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{oops");
    expect(bad.statusCode).toBe(400);

    const missing = await request(app).get("/api/nothing-here");
    expect(missing.statusCode).toBe(404);
  });

  it("rejects oversized bodies", async () => {
    const res = await request(app).post("/api/tasks").set("Authorization", bearer()).send({ title: "x".repeat(20000) });
    expect(res.statusCode).toBe(413);
  });
});

describe("auth input", () => {
  it("rejects NoSQL operators sent as email on register and login", async () => {
    const reg = await request(app).post("/api/auth/register").send({ name: "A", email: { $gt: "" }, password: "password123" });
    expect(reg.statusCode).toBe(400);

    const login = await request(app).post("/api/auth/login").send({ email: { $gt: "" }, password: "password123" });
    expect(login.statusCode).toBe(400);
    expect(User.findOne).not.toHaveBeenCalled();
  });

  it("enforces password rules", async () => {
    const body = { name: "A", email: "a@example.com" };
    const short = await request(app).post("/api/auth/register").send({ ...body, password: "abc12" });
    const noNumber = await request(app).post("/api/auth/register").send({ ...body, password: "onlyletters" });
    const tooLong = await request(app).post("/api/auth/register").send({ ...body, password: "a1".repeat(40) });
    expect([short.statusCode, noNumber.statusCode, tooLong.statusCode]).toEqual([400, 400, 400]);
  });

  it("does not leak internal error details", async () => {
    User.findOne.mockRejectedValue(new Error("connection string mongodb://secret"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).post("/api/auth/register").send({ name: "A", email: "a@example.com", password: "password123" });
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/mongodb|secret/);
  });

  it("rate limits repeated failed logins", async () => {
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    let last;
    for (let i = 0; i < 21; i++) {
      last = await request(app).post("/api/auth/login").send({ email: "nobody@example.com", password: "password123" });
    }
    expect(last.statusCode).toBe(429);
  });
});

describe("task routes", () => {
  it("require a valid token", async () => {
    expect((await request(app).get("/api/tasks")).statusCode).toBe(401);
    expect((await request(app).get("/api/tasks").set("Authorization", "Bearer nonsense")).statusCode).toBe(401);

    const expired = bearer({ expiresIn: -10 });
    expect((await request(app).get("/api/tasks").set("Authorization", expired)).statusCode).toBe(401);

    const unsigned = `Bearer ${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(`{"id":"${userId}"}`).toString("base64url")}.`;
    expect((await request(app).get("/api/tasks").set("Authorization", unsigned)).statusCode).toBe(401);
  });

  it("only accept known filter values", async () => {
    const injected = await request(app).get("/api/tasks?status[$ne]=x").set("Authorization", bearer());
    expect(injected.statusCode).toBe(400);

    const badPriority = await request(app).get("/api/tasks?priority=Urgent").set("Authorization", bearer());
    expect(badPriority.statusCode).toBe(400);
    expect(Task.find).not.toHaveBeenCalled();
  });

  it("escape the search text before it becomes a regex", async () => {
    Task.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });
    await request(app).get("/api/tasks?search=" + encodeURIComponent("(a+)+.*")).set("Authorization", bearer());
    const filter = Task.find.mock.calls[0][0];
    expect(filter.title.$regex).toBe("\\(a\\+\\)\\+\\.\\*");
    expect(String(filter.user)).toBe(userId);
  });

  it("turn away malformed ids without touching the database", async () => {
    const res = await request(app).get("/api/tasks/not-an-id").set("Authorization", bearer());
    expect(res.statusCode).toBe(404);
    expect(Task.findOne).not.toHaveBeenCalled();
  });

  it("validate fields on create and ignore a client-supplied owner", async () => {
    const badPriority = await request(app).post("/api/tasks").set("Authorization", bearer()).send({ title: "x", priority: "Urgent" });
    const longTitle = await request(app).post("/api/tasks").set("Authorization", bearer()).send({ title: "x".repeat(121) });
    const badDate = await request(app).post("/api/tasks").set("Authorization", bearer()).send({ title: "x", dueDate: "not a date" });
    expect([badPriority.statusCode, longTitle.statusCode, badDate.statusCode]).toEqual([400, 400, 400]);

    Task.create.mockImplementation(async (doc) => doc);
    const ok = await request(app).post("/api/tasks").set("Authorization", bearer()).send({ title: " Write report ", user: "someone-else", isAdmin: true });
    expect(ok.statusCode).toBe(201);
    const saved = Task.create.mock.calls[0][0];
    expect(saved.title).toBe("Write report");
    expect(String(saved.user)).toBe(userId);
    expect(saved.isAdmin).toBeUndefined();
  });
});
