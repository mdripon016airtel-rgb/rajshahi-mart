
export function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: 'Requested resource was not found'
  });
}

export function errorHandler(err, req, res, next) {
  console.error(err);

  const requestedStatus = Number(err.status || err.statusCode);

  const status =
    Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus <= 599
      ? requestedStatus
      : 500;

  if (res.headersSent) {
    return next(err);
  }

  res.status(status).json({
    success: false,
    message: status >= 500
      ? 'Internal server error'
      : err.message || 'Request failed'
  });
}
