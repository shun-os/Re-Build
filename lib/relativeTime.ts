// 「3日前」「2週間前」「1ヶ月前」「1年前」の形で、いつ書かれたかを短く出す。
// 細かい日時（秒まで）は、データの中に残してあり、画面には出さない
export function relativeTime(iso: string, now: number = Date.now()): string {
  const sec = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  const min = Math.floor(sec / 60);
  const hour = Math.floor(min / 60);
  const day = Math.floor(hour / 24);
  if (min < 1) return "たった今";
  if (hour < 1) return `${min}分前`;
  if (day < 1) return `${hour}時間前`;
  if (day < 7) return `${day}日前`;
  if (day < 30) return `${Math.floor(day / 7)}週間前`;
  if (day < 365) return `${Math.floor(day / 30)}ヶ月前`;
  return `${Math.floor(day / 365)}年前`;
}
