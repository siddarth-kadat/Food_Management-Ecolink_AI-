class AppError extends Error {
  constructor(statusCode, detail, headers = null) {
    super(detail);
    this.statusCode = statusCode;
    this.detail = detail;
    this.headers = headers;
  }
}

module.exports = { AppError };
