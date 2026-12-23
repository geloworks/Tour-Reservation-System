import { peso } from "../../utils/formatters.js";
import { getTimestamp, isOperatorRole } from "../../utils/adminUtils.js";
import { auth } from "../../services/firebase/firebase.js";

export function AdminLoading() {
  return (
    <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-20 text-center text-sm text-[var(--text-muted)]">
      Loading Firebase data…
    </div>
  );
}

export function Dashboard({ data, earnings, activities = [] }) {
  const currentAdmin = auth.currentUser;
  const isAdminProfile = (user) => {
    const role = String(user.role || "").trim().toLowerCase();
    return ["admin", "administrator"].includes(role)
      || user.id === currentAdmin?.uid
      || String(user.email || "").toLowerCase()
        === currentAdmin?.email?.toLowerCase();
  };
  const customerCount = data.users.filter(
    (user) => !isAdminProfile(user) && !isOperatorRole(user.role),
  ).length;
  const operatorCount = data.users.filter(
    (user) => !isAdminProfile(user) && isOperatorRole(user.role),
  ).length;
  const cards = [
    ["Revenue", peso.format(earnings)],
    ["Tour packages", data.tourPackages.length],
    ["Bookings", data.bookings.length],
    ["Customers", customerCount],
    ["Operators", operatorCount],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map(([label, value]) => (
          <article
            key={label}
            className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <p className="text-xs text-[#7b8980]">{label}</p>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
      <section className="overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] p-6">
          <h2 className="text-base font-semibold">Recent activity</h2>
          <p className="mt-1 text-sm text-[#7b8980]">
            The latest activity recorded across customers, tour operators, and administrators.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-162.5 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-6 py-3">User</th>
                <th className="px-6 py-3">Activity</th>
                <th className="px-6 py-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {[...activities]
                .sort((first, second) => getTimestamp(second) - getTimestamp(first))
                .slice(0, 10)
                .map((activity) => (
                  <tr key={activity.id} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className="px-6 py-4">
                      <p className="font-semibold">{activity.userName || "Unknown user"}</p>
                      <p className="text-xs text-[#879289]">{activity.userEmail}</p>
                    </td>
                    <td className="px-6 py-4">{activity.description}</td>
                    <td className="px-6 py-4 text-[#879289]">
                      {formatActivityDate(activity.createdAt)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!activities.length && (
          <p className="px-6 py-8 text-center text-sm text-[#7a8780]">
            No user activity has been recorded yet.
          </p>
        )}
      </section>
    </div>
  );
}

function formatActivityDate(timestamp) {
  const date = timestamp?.toDate?.();
  return date
    ? date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
    : "Just now";
}
