// The same route or book has the same logical position ID for every reader.
// The MongoDB key, unlike that public ID, must be unique across accounts.
export function positionKey(userId: string, id: string) {
  return JSON.stringify([userId, id]);
}
