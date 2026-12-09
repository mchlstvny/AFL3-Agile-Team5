// Client for the Go login API. Requests are same-origin JSON; the session is
// an HttpOnly cookie, so scripts never see or store the token.

export class ApiError extends Error {
  constructor(status, message, retryAfterSeconds = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const GENERIC_ERROR = 'Something went wrong. Please try again.';

/** @param {typeof fetch} [fetchImpl] injectable for tests */
export function createApi(fetchImpl = (...args) => globalThis.fetch(...args)) {
  async function request(path, { method = 'GET', body } = {}) {
    const init = {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetchImpl(path, init);
    } catch {
      throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
    }

    let data = null;
    if ((response.headers.get('Content-Type') || '').includes('application/json')) {
      data = await response.json().catch(() => null);
    }
    if (!response.ok) {
      const retryAfter = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
      const message = data && typeof data.error === 'string' ? data.error : GENERIC_ERROR;
      throw new ApiError(response.status, message, Number.isFinite(retryAfter) ? retryAfter : null);
    }
    return data;
  }

  return {
    /** @returns {Promise<{username: string}>} */
    login: (username, password) => request('/api/login', { method: 'POST', body: { username, password } }),
    logout: () => request('/api/logout', { method: 'POST' }),
    /** @returns {Promise<{username: string}>} */
    me: () => request('/api/me'),
  };
}
