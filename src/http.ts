/** Requests go through Obsidian, which is not subject to browser CORS rules. */
import { requestUrl, RequestUrlParam } from 'obsidian';

export class HttpError extends Error {
	constructor(readonly status: number) {
		super(`HTTP ${status}`);
	}
}

export async function getText(request: RequestUrlParam): Promise<string> {
	const response = await requestUrl({ ...request, throw: false });
	if (response.status >= 400) throw new HttpError(response.status);
	return response.text;
}

export async function getJson<T>(request: RequestUrlParam): Promise<T> {
	const text = await getText(request);
	try {
		return JSON.parse(text) as T;
	} catch {
		throw new Error('unexpected response (not JSON), possibly a bot check');
	}
}
