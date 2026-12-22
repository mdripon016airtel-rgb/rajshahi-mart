export function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: 'Requested resource was not found'
  });
}

export function errorHandler(err, req, res, next) {
  console.error(err);

  const status = Number(err.status) || 500;

  res.status(status).json({
    success: false,
    message: status >= 500
      ? 'Internal server error'
      : err.message
  });
}
