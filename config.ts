/** The LIFF app of this site. Who copies this project changes this and site.ts, see docs/DEPLOY.md. */
export const LIFF_ID = "2011488371-PCGKbhRT";
/** The LINE Login channel this LIFF app belongs to */
export const CHANNEL_ID = LIFF_ID.split("-")[0];

/** The code of the site that runs, for everybody who uses it. Who changes the code and lets others use it must put the address of their own here: the license asks for it. */
export const SOURCE = "https://github.com/Lyle-Stack/this-time";

/** Numbers that a person who copies this project may want to change */
export const CONFIG = {
  /** Groups on the whole site */
  maxGroups: 500,
  /** A declined request stays visible this many days, then it goes and the person can ask again */
  keepDeclinedDays: 7,
  /** Events that are not over, in one group; the ones waiting for a yes count too */
  maxLive: 30,
  /** Ended and canceled events go after this many days, pictures this many days after the last event that shows them */
  keepEndedDays: 90,
  keepPhotoDays: 30,
  photosPerEvent: 3,
  /** Extra fields: questions for the people who sign up, and lines on the event itself */
  maxFields: 5,
  /** What a new event starts with */
  waitPlaces: 4,
  leaveHours: 3,
  confirmHours: 3,
  /** The longest a host can set for both of the above: one week */
  maxHours: 168,
  /** Friends remembered for each person in a group, the ones brought last */
  keepFriends: 30,
  payLabels: ["LINE 轉帳", "帳戶轉帳", "現金"],
  /** Kinds of payment one group can add to these */
  maxOwnPayLabels: 5,
  /** A group's own picture is cut to a square of this many pixels */
  groupPhotoSize: 300,
  /** First day of a week in every calendar */
  weekStart: "mon",
  /** Everybody here lives by the same clock, without summer time */
  hoursFromUtc: 8,
  /** Long lists show this many at a time, and offer a search when they are longer than searchFrom */
  pageSize: 30,
  searchFrom: 10,
  /** Milliseconds without typing before a search starts */
  searchWait: 2000,
  /** Milliseconds until an open page looks for news by itself */
  lookAgain: 60_000,
} as const;
