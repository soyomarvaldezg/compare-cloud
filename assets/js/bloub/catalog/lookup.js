/** Known preset IDs always resolve. JavaScript callers can supply unknown strings. */
function createLookup(entries) {
    const index = new Map(entries.map((entry) => [entry.id, entry]));
    function find(id) {
        return index.get(id);
    }
    return find;
}
export { createLookup };
