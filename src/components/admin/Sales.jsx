import { useMemo, useState } from "react";
import { peso } from "../../utils/formatters.js";

export function Sales({
  bookings,
  title = "Sales & Earnings",
  description = "Sales & Earnings generated from confirmed and completed bookings",
}) {
  const [period, setPeriod] = useState("month");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const { start, end, buckets } = useMemo(() => {
    const selected = new Date(`${selectedDate}T00:00:00`);
    const rangeStart = new Date(selected);
    let rangeEnd;
    let chartBuckets;

    if (period === "day") {
      rangeEnd = new Date(rangeStart);
      rangeEnd.setDate(rangeEnd.getDate() + 1);
      chartBuckets = [{
        label: rangeStart.toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
        }),
        matches: (bookingDate) => isSameDay(bookingDate, rangeStart),
        value: 0,
      }];
    } else if (period === "week") {
      const day = rangeStart.getDay();
      rangeStart.setDate(rangeStart.getDate() - (day === 0 ? 6 : day - 1));
      rangeEnd = new Date(rangeStart);
      rangeEnd.setDate(rangeEnd.getDate() + 7);
      chartBuckets = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(rangeStart);
        date.setDate(date.getDate() + index);
        return {
          label: date.toLocaleDateString("en-PH", { weekday: "short" }),
          matches: (bookingDate) => isSameDay(bookingDate, date),
          value: 0,
        };
      });
    } else if (period === "year") {
      rangeStart.setMonth(0, 1);
      rangeEnd = new Date(rangeStart.getFullYear() + 1, 0, 1);
      chartBuckets = Array.from({ length: 12 }, (_, index) => ({
        label: new Date(rangeStart.getFullYear(), index, 1).toLocaleDateString(
          "en-PH",
          { month: "short" },
        ),
        matches: (bookingDate) =>
          bookingDate.getFullYear() === rangeStart.getFullYear() &&
          bookingDate.getMonth() === index,
        value: 0,
      }));
    } else {
      rangeStart.setDate(1);
      rangeEnd = new Date(rangeStart.getFullYear(), rangeStart.getMonth() + 1, 1);
      const daysInMonth = new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth() + 1,
        0,
      ).getDate();
      chartBuckets = Array.from({ length: daysInMonth }, (_, index) => {
        const date = new Date(rangeStart);
        date.setDate(index + 1);
        return {
          label: String(index + 1),
          matches: (bookingDate) => isSameDay(bookingDate, date),
          value: 0,
        };
      });
    }

    return { start: rangeStart, end: rangeEnd, buckets: chartBuckets };
  }, [period, selectedDate]);

  const sales = useMemo(() => {
    const transactions = bookings
      .filter(
        (booking) =>
          ["confirmed", "completed"].includes(
            String(booking.status || "").toLowerCase(),
          ),
      )
      .map((booking) => ({ booking, bookingDate: getBookingDate(booking) }))
      .filter(
        ({ bookingDate }) =>
          bookingDate && bookingDate >= start && bookingDate < end,
      )
      .sort((first, second) => second.bookingDate - first.bookingDate);
    const periodBuckets = buckets.map((bucket) => ({ ...bucket }));
    let total = 0;
    transactions.forEach(({ booking, bookingDate }) => {
      const amount = Number(booking.amount || 0);
      total += amount;
      const bucket = periodBuckets.find((item) => item.matches(bookingDate));
      if (bucket) bucket.value += amount;
    });
    return { total, buckets: periodBuckets, transactions };
  }, [bookings, buckets, start, end]);

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredTransactions = sales.transactions.filter(({ booking }) =>
    [
      booking.id,
      booking.customerName,
      booking.customerEmail,
      booking.tourName,
      booking.packageName,
      booking.tourId,
    ].some((value) =>
      String(value || "").toLowerCase().includes(normalizedSearchTerm),
    ),
  );
  const max = Math.max(...sales.buckets.map((item) => item.value), 1);
  const periodLabel =
    period === "day"
      ? "Daily"
      : period === "week"
        ? "Weekly"
        : period === "year"
          ? "Yearly"
          : "Monthly";
  return (
    <section className="rounded-2xl border border-[#e3e9e3] bg-white p-6 shadow-sm">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-xl font-bold">{title}</h2>
          <p className="mt-1 text-sm text-[#7a8780]">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-[#718078]">
            View
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="mt-1 block rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm font-normal text-[#303630]"
            >
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-[#718078]">
            Date
            <input
              type={period === "year" ? "number" : "date"}
              min={period === "year" ? "2000" : undefined}
              max={period === "year" ? "2100" : undefined}
              value={
                period === "year"
                  ? selectedDate.slice(0, 4)
                  : selectedDate
              }
              onChange={(event) =>
                setSelectedDate(
                  period === "year"
                    ? `${event.target.value}-01-01`
                    : event.target.value,
                )
              }
              className="mt-1 block w-36 rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm font-normal text-[#303630]"
            />
          </label>
        </div>
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-[#9aa69c]">
        {periodLabel} sales
      </p>
      <p className="mt-6 text-4xl font-bold text-[#315b47]">
        {peso.format(sales.total)}
      </p>
      <div className="mt-10 flex h-48 items-end gap-1 border-b border-[#edf0eb] sm:gap-3">
        {sales.buckets.map((item) => (
          <div
            key={item.label}
            className="flex h-full flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="hidden text-[10px] text-[#8b968e] sm:block">
              {item.value ? peso.format(item.value) : ""}
            </span>
            <div
              className="w-full max-w-12 rounded-t-md bg-[#bcd4bf]"
              style={{
                height: `${Math.max((item.value / max) * 80, item.value ? 8 : 2)}%`,
              }}
            />
            <span className="text-[10px] text-[#8b968e] sm:text-xs">
              {item.label}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-bold">Sales history</h3>
          <p className="text-xs text-[#7a8780]">
            Showing {filteredTransactions.length} of {sales.transactions.length}{" "}
            confirmed or completed{" "}
            {sales.transactions.length === 1 ? "booking" : "bookings"} · amounts
            shown here make up the {periodLabel.toLowerCase()} total
          </p>
        </div>
        <label className="mb-3 block max-w-lg text-xs font-semibold text-[#59675e]">
          Search sales history
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Customer, email, or tour"
            className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
          />
        </label>
        {filteredTransactions.length ? (
          <div className="overflow-x-auto rounded-xl border border-[#e3e9e3]">
            <table className="w-full min-w-180 text-left text-sm">
              <thead className="bg-[#f7f9f6] text-[10px] uppercase tracking-wider text-[#879289]">
                <tr>
                  <th className="px-4 py-3">Booking date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Tour</th>
                  <th className="px-4 py-3">Departure</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map(({ booking, bookingDate }) => (
                  <tr
                    key={booking.id}
                    className="border-t border-[#edf0eb] last:border-0"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      {bookingDate.toLocaleDateString("en-PH")}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        {booking.customerName || "Customer"}
                      </p>
                      <p className="mt-0.5 text-xs text-[#7a8780]">
                        {booking.customerEmail || "No email"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {booking.tourName || booking.packageName || booking.tourId || "Tour"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {booking.tourDate || "—"}
                    </td>
                    <td className="px-4 py-3">{booking.status || "Confirmed"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                      {peso.format(Number(booking.amount || 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[#dfe7df] px-4 py-8 text-center text-sm text-[#7a8780]">
            {sales.transactions.length
              ? "No sales match your search."
              : "No confirmed sales for this period."}
          </p>
        )}
      </div>
    </section>
  );
}

function getBookingDate(booking) {
  const date = booking.createdAt?.toDate?.() || new Date(booking.date || "");
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameDay(first, second) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}
