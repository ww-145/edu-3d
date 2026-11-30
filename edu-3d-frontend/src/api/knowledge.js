import request from './request';

const documents = '/knowledge/documents';

export function getCourseDocuments() {
  return request.get(documents);
}

export function publishCourseDocument(file, title) {
  const body = new FormData();
  body.append('file', file);
  if (title.trim()) body.append('title', title.trim());
  return request.post(documents, body);
}

export function deleteCourseDocument(id) {
  return request.delete(`${documents}/${encodeURIComponent(id)}`);
}
