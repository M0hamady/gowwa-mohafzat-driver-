// كاش قراءة قصير في الذاكرة: التنقل بين الشاشات ما يعيدش
// تحميل نفس البيانات من السيرفر. الطلب بيطلع وقت الحاجة بس —
// أول مرة، أو بعد ما البيانات تقدم، أو بضغطة «حدّث»، أو بعد
// كتابة غيّرت اللي الشاشة بتعرضه.
export const GET_CACHE_TTL_MS = 60000;

export function createGetCache(ttlMs = GET_CACHE_TTL_MS) {
  const entries = new Map();
  return {
    // البيانات لو لسه طازة، وإلا null فيطلع طلب واحد جديد.
    fresh(path, now = Date.now()) {
      const entry = entries.get(path);
      if (!entry) return null;
      if (now - entry.at >= ttlMs) {
        entries.delete(path);
        return null;
      }
      return entry.data;
    },
    set(path, data, now = Date.now()) {
      entries.set(path, { at: now, data });
    },
    // مسح اللي يطابق جزء من المسار بس، مش كل حاجة.
    invalidate(match) {
      if (!match) {
        entries.clear();
        return;
      }
      for (const path of [...entries.keys()]) {
        if (path.includes(match)) entries.delete(path);
      }
    },
    clear() {
      entries.clear();
    },
  };
}
