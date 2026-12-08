export const NEW_INDUSTRY_OPTION = "__new_industry__";

export function normalizeIndustryName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export function openChapterIndustries(
  chapterId: string,
  seats: readonly { chapter_id: string; industry_id: string; status: string }[],
  industries: readonly { id: string; name: string }[],
) {
  if (!chapterId) return [];
  const openIds = new Set(seats.filter((seat) => seat.chapter_id === chapterId && seat.status === "open").map((seat) => seat.industry_id));
  const names = new Set<string>();
  return industries.filter((industry) => openIds.has(industry.id))
    .sort((a, b) => normalizeIndustryName(a.name).localeCompare(normalizeIndustryName(b.name)))
    .filter((industry) => {
      const name = normalizeIndustryName(industry.name).toLowerCase();
      if (names.has(name)) return false;
      names.add(name);
      return true;
    });
}