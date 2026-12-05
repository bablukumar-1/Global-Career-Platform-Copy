/**
 * Operational application error with HTTP status code and machine-readable error code.
 */
export class AppError extends Error {
  /**
   * @param {string} message - Safe client-facing error message.
   * @param {number} [statusCode=500] - HTTP status code.
   * @param {string} [code='REQUEST_ERROR'] - Machine-readable error code.
   */
  constructor(message, statusCode = 500, code = 'REQUEST_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
