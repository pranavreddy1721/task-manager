// Needs a database (mongodb-memory-server), same as auth.test.js
process.env.JWT_SECRET = "test_secret_key_for_jest_that_is_long_enough";

const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../app");

let mongoServer;
let tokenA;
let tokenB;

const register = async (name, email) => {
  const res = await request(app).post("/api/auth/register").send({ name, email, password: "password123" });
  return res.body.token;
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  tokenA = await register("Alice", "alice@example.com");
  tokenB = await register("Bob", "bob@example.com");
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

const as = (token) => ({ Authorization: `Bearer ${token}` });

describe("Tasks API", () => {
  let taskId;

  it("creates a task", async () => {
    const res = await request(app).post("/api/tasks").set(as(tokenA)).send({ title: "Write tests", priority: "High" });
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe("Pending");
    taskId = res.body._id;
  });

  it("lists only the caller's tasks", async () => {
    const mine = await request(app).get("/api/tasks").set(as(tokenA));
    const theirs = await request(app).get("/api/tasks").set(as(tokenB));
    expect(mine.body).toHaveLength(1);
    expect(theirs.body).toHaveLength(0);
  });

  it("hides one user's task from another", async () => {
    const get = await request(app).get(`/api/tasks/${taskId}`).set(as(tokenB));
    const put = await request(app).put(`/api/tasks/${taskId}`).set(as(tokenB)).send({ title: "hijacked" });
    const del = await request(app).delete(`/api/tasks/${taskId}`).set(as(tokenB));
    expect([get.statusCode, put.statusCode, del.statusCode]).toEqual([404, 404, 404]);
  });

  it("updates a task and can clear its due date", async () => {
    await request(app).put(`/api/tasks/${taskId}`).set(as(tokenA)).send({ dueDate: "2030-01-15" });
    const res = await request(app).put(`/api/tasks/${taskId}`).set(as(tokenA)).send({ status: "Completed", dueDate: null });
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe("Completed");
    expect(res.body.dueDate).toBeNull();
  });

  it("filters by status and search", async () => {
    const done = await request(app).get("/api/tasks?status=Completed&search=tests").set(as(tokenA));
    const pending = await request(app).get("/api/tasks?status=Pending").set(as(tokenA));
    expect(done.body).toHaveLength(1);
    expect(pending.body).toHaveLength(0);
  });

  it("deletes a task", async () => {
    const res = await request(app).delete(`/api/tasks/${taskId}`).set(as(tokenA));
    expect(res.statusCode).toBe(200);
    const after = await request(app).get(`/api/tasks/${taskId}`).set(as(tokenA));
    expect(after.statusCode).toBe(404);
  });
});
