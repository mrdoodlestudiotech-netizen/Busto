export async function requestJson(
  path,
  init,
  fallbackMessage = "Request failed",
  emptyResponse = null
) {
  const res = await fetch(path, init);

  let data = emptyResponse;

  try {
    data = await res.json();
  } catch (e) {
    // No response body
  }

  if (!res.ok) {
    const err = new Error(
      (data && data.error) || fallbackMessage
    );

    err.status = res.status;
    throw err;
  }

  return data;
}