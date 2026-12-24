/* A broken trick must never stop the talk: every page runs through guard(). */
export const errors = [];

export function report(where, error) {
  errors.push(`${where}: ${error?.stack || error}`);
  console.error(where, error);
}

export function guard(where, action) {
  try {
    const result = action();
    if (result?.catch) return result.catch((error) => report(where, error));
    return result;
  } catch (error) {
    report(where, error);
  }
}
