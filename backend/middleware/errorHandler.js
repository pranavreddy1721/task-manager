const notFound = (req, res) => {
  res.status(404).json({ message: "Route not found" });
};

// Last stop for anything that throws. The real error goes to the server log,
// the client only gets a generic message so no internals leak out.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Request body is not valid JSON" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body is too large" });
  }
  console.error(err);
  res.status(500).json({ message: "Something went wrong on the server" });
};

module.exports = { notFound, errorHandler };
