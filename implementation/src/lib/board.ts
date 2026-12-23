/**
 * Board members (036): a list of names kept by the administrator. A meeting
 * shows those in office on its date, and anyone already marked at it, so that
 * changing a mandate never changes a past meeting. No database here: the
 * meetings screen uses it too.
 */
type Dated = string | Date;

export type Mandate = { id: string; startDate: Dated; endDate: Dated | null };
type MeetingLike = { date: Dated; attendances: Array<{ memberId: string; present?: boolean }> };

const dayOf = (date: Dated) => (typeof date === "string" ? date : date.toISOString()).slice(0, 10);

/** In office on that day, the first and the last day included. */
export function inOffice(member: Mandate, date: Dated) {
  const day = dayOf(date);
  return dayOf(member.startDate) <= day && (!member.endDate || dayOf(member.endDate) >= day);
}

/** The members to mark at a meeting. */
export function meetingRoster<M extends Mandate>(members: M[], meeting: MeetingLike) {
  return members.filter(
    (member) => inOffice(member, meeting.date) || meeting.attendances.some((a) => a.memberId === member.id)
  );
}

/** Meetings held while in office, and how many of them attended. */
export function presenceOf(member: Mandate, meetings: MeetingLike[]) {
  const held = meetings.filter((meeting) => meetingRoster([member], meeting).length > 0);
  const present = held.filter((meeting) =>
    meeting.attendances.some((a) => a.memberId === member.id && a.present)
  ).length;
  return { meetings: held.length, present };
}
