export function validate(schema, source = 'body') {
  return (request, _response, next) => {
    const parsed = schema.safeParse(request[source]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: 'Kontrollér feltet og prøv igen.',
      }));
      const error = new Error('Nogle oplysninger mangler eller er ugyldige.');
      error.status = 400;
      error.code = 'INVALID_REQUEST';
      error.details = details;
      return next(error);
    }
    request[source] = parsed.data;
    return next();
  };
}
