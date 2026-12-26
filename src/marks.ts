type Tone = "purple" | "pink" | "blue" | "mint" | "yellow" | "orange";
/** Pictures a group can choose from, each with a name to read aloud and its own color */
export const MARK_GROUPS: [string, Record<string, [name: string, tone: Tone]>][] = [
  ["運動", {badminton: ["羽球", "mint"], basketball: ["籃球", "orange"], soccer: ["足球", "blue"], volleyball: ["排球", "yellow"], tennis: ["網球", "mint"], baseball: ["棒球", "pink"], football: ["美式足球", "purple"], bowling: ["保齡球", "blue"], golf: ["高爾夫", "mint"], billiards: ["撞球", "yellow"], running: ["跑步", "orange"], boxing: ["拳擊", "pink"], martial: ["武術", "blue"], skateboard: ["滑板", "purple"], rollerskate: ["溜冰", "yellow"], iceskate: ["冰刀", "blue"], ski: ["滑雪", "pink"], trophy: ["獎盃", "mint"]}],
  ["戶外", {hike: ["登山", "yellow"], tent: ["露營", "mint"], mountain: ["雪山", "blue"], tree: ["樹", "yellow"], bike: ["單車", "pink"], beach: ["海灘", "blue"], wave: ["海浪", "yellow"], diving: ["潛水", "mint"], canoe: ["獨木舟", "blue"], sailboat: ["帆船", "pink"], fishing: ["釣魚", "mint"], kite: ["風箏", "yellow"], scooter: ["機車", "purple"], car: ["開車", "orange"], backpack: ["背包", "yellow"]}],
  ["其他", {cake: ["蛋糕", "pink"], coffee: ["咖啡", "yellow"], pot: ["火鍋", "blue"], dice: ["骰子", "purple"], guitar: ["吉他", "orange"], microphone: ["唱歌", "pink"], movie: ["電影", "mint"], books: ["書", "yellow"], paw: ["寵物", "purple"], sparkles: ["亮晶晶", "blue"], calendar: ["月曆", "pink"]}],
];
