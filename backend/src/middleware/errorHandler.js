const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  const code =
    error.code || (statusCode >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR");
  const message =
    error.message || (statusCode >= 500 ? "Internal server error" : "Request failed");

  if (statusCode >= 500) {
    console.error(error);
  }

  const payload = {
    success: false,
    message,
    code,
  };

  if (error.details && process.env.NODE_ENV !== "production") {
    payload.details = error.details;
  }

  if (error.bannedUntil) {
    payload.bannedUntil = error.bannedUntil;
  }

  return res.status(statusCode).json(payload);
};

module.exports = errorHandler;
