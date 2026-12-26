/** Pretend LINE users for working without LINE. The log-in button lets you pick one, or open the site with ?as=min */
const picture = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'><path fill='${color}' d='M0 0h9v9H0z'/><circle cx='4.5' cy='3.5' r='1.6' fill='white'/><path fill='white' d='M1.5 9a3 3 0 0 1 6 0z'/></svg>`)}`;

export const PEOPLE = {
  owner: {sub: "U00000000000000000000000000owner0", name: "站長阿德", picture: picture("#ffb38a")},
  min: {sub: "U0000000000000000000000000000min0", name: "Ming Wang Taipei", picture: picture("#87b8ff")},
  jay: {sub: "U0000000000000000000000000000jay0", name: "Jay Chen"},
  mei: {sub: "U0000000000000000000000000000mei0", name: "小美", picture: picture("#ff9ec4")},
  plain: {sub: "U000000000000000000000000000long0", name: "住在隔壁巷子的王大明先生和他的家人們 SuperLongName"},
};
/** Tests make up as many as they need: "t-" and a name */
export type Name = keyof typeof PEOPLE | `t-${string}`;
export function personOf(name: string | null): {sub: string; name: string; picture?: string} | undefined {
  if (name && name in PEOPLE) return PEOPLE[name as keyof typeof PEOPLE];
  if (name?.startsWith("t-")) return {sub: `Utest-${encodeURIComponent(name.slice(2))}`, name: name.slice(2)};
}
