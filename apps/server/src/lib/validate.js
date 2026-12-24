import { ApiError } from './util.js';

export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    throw new ApiError(400, `${path}${issue?.message || '参数校验失败'}`, 'VALIDATION', result.error.flatten());
  }
  return result.data;
}
