import { doc, getDoc } from "firebase/firestore";
import { jsPDF } from "jspdf";
import { useEffect, useState } from "react";
import BrandMark from "../common/BrandMark.jsx";
import { db } from "../../services/firebase/firebase.js";
import { peso } from "../../utils/formatters.js";

function toDate(value) {
  if (!value) return null;
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;

  const stringValue = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(stringValue)
    ? new Date(`${stringValue}T00:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value, fallback = "Date to be confirmed") {
  const date = toDate(value);
  return date
    ? date.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : fallback;
}

function formatGuests(booking) {
  const guests = Number(booking.guests || 0);
  const adults = Number(booking.adults);
  const children = Number(booking.children || 0);

  if (Number.isInteger(adults) && adults > 0) {
    const total = guests || adults + children;
    return `${adults} adult${adults === 1 ? "" : "s"}, ${children} child${children === 1 ? "" : "ren"}, ${total} total`;
  }

  const total = guests || 1;
  return `${total} ${total === 1 ? "guest" : "guests"}`;
}

function TicketDetail({ label, children }) {
  return (
    <div className="rounded-xl border border-[#e3e9e3] bg-[#fbfcf9] px-4 py-3 shadow-[0_4px_14px_rgba(49,91,71,0.04)]">
      <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#71866f]">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-[#20231f]">
        {children}
      </p>
    </div>
  );
}

function pdfLines(pdf, value, maxWidth, maxLines = 1) {
  const lines = pdf.splitTextToSize(String(value || ""), maxWidth);
  if (lines.length <= maxLines) return lines;

  const visibleLines = lines.slice(0, maxLines);
  const lastLine = visibleLines[maxLines - 1].trimEnd();
  visibleLines[maxLines - 1] = `${lastLine.slice(0, Math.max(0, lastLine.length - 1))}\u2026`;
  return visibleLines;
}

function formatPdfAmount(value) {
  return peso.format(Number(value || 0)).replace("\u20b1", "PHP ");
}

async function imageToJpegDataUrl(source, targetAspectRatio = null) {
  if (!source) return null;

  try {
    const response = await fetch(source);
    if (!response.ok) return null;
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = objectUrl;
      });
      if (!image.naturalWidth || !image.naturalHeight) return null;

      const sourceWidth = image.naturalWidth;
      const sourceHeight = image.naturalHeight;
      let cropWidth = sourceWidth;
      let cropHeight = sourceHeight;
      let cropX = 0;
      let cropY = 0;

      if (targetAspectRatio && Number.isFinite(targetAspectRatio) && targetAspectRatio > 0) {
        const sourceAspectRatio = sourceWidth / sourceHeight;
        if (sourceAspectRatio > targetAspectRatio) {
          cropWidth = sourceHeight * targetAspectRatio;
          cropX = (sourceWidth - cropWidth) / 2;
        } else if (sourceAspectRatio < targetAspectRatio) {
          cropHeight = sourceWidth / targetAspectRatio;
          cropY = (sourceHeight - cropHeight) / 2;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(cropWidth));
      canvas.height = Math.max(1, Math.round(cropHeight));
      canvas
        .getContext("2d")
        .drawImage(
          image,
          cropX,
          cropY,
          cropWidth,
          cropHeight,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.9),
        height: canvas.height,
        width: canvas.width,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch (imageError) {
    console.warn("Unable to prepare an image for the ticket PDF:", imageError);
    return null;
  }
}

function addPdfImage(pdf, imageData, x, y, width, height) {
  if (!imageData?.dataUrl) return false;

  try {
    pdf.addImage(imageData.dataUrl, "JPEG", x, y, width, height, undefined, "FAST");
    return true;
  } catch (imageError) {
    console.warn("Unable to add an image to the ticket PDF:", imageError);
    return false;
  }
}

function PrintableTicket({ booking, onClose }) {
  const status = String(booking.status || "Confirmed");
  const isCompleted = status.toLowerCase() === "completed";
  const packageId = booking.tourId || booking.packageId || "";
  const [tourPackage, setTourPackage] = useState(null);
  const [packageLoading, setPackageLoading] = useState(Boolean(packageId));
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const customerName =
    booking.customerName || booking.userName || booking.customerEmail || "Traveler";
  const reference = String(booking.id || "Unavailable");
  const shortReference = reference.length > 12
    ? reference.slice(-12).toUpperCase()
    : reference.toUpperCase();
  const packageImage = tourPackage?.image || booking.image || "";
  const itinerary = Array.isArray(tourPackage?.itineraries)
    ? tourPackage.itineraries
    : Array.isArray(booking.itineraries)
      ? booking.itineraries
      : [];

  useEffect(() => {
    if (!packageId) {
      setTourPackage(null);
      setPackageLoading(false);
      return undefined;
    }

    let isCurrent = true;
    setTourPackage(null);
    setPackageLoading(true);
    getDoc(doc(db, "tourPackages", packageId))
      .then((snapshot) => {
        if (!isCurrent) return;
        setTourPackage(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
      })
      .catch((packageLoadError) => {
        console.error("Unable to load package details for printable ticket:", packageLoadError);
        if (isCurrent) setTourPackage(null);
      })
      .finally(() => {
        if (isCurrent) setPackageLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [packageId]);

  async function downloadTicketPdf() {
    if (packageLoading || isDownloading) return;

    setIsDownloading(true);
    setDownloadError("");

    try {
      const visibleItinerary = itinerary.slice(0, 18);
      const pdf = new jsPDF({
        compress: true,
        format: "a4",
        orientation: "portrait",
        unit: "mm",
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const coverHeight = 32;
      const [packageData, itineraryImages] = await Promise.all([
        imageToJpegDataUrl(packageImage, pageWidth / coverHeight),
        Promise.all(visibleItinerary.map((stop) => imageToJpegDataUrl(stop.image))),
      ]);
      const card = { x: 0, y: 0, width: pageWidth, height: pageHeight };
      const innerX = 14;
      const innerRight = pageWidth - innerX;
      const innerWidth = innerRight - innerX;
      const green = [49, 91, 71];
      const lightGreen = [207, 224, 207];
      const border = [223, 231, 223];
      const muted = [113, 134, 111];
      const dark = [32, 35, 31];

      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");

      let y = card.y;
      const logoX = innerX;
      const logoY = y + 4;
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...border);
      pdf.roundedRect(logoX, logoY, 13, 13, 3, 3, "F");
      pdf.setFillColor(...green);
      pdf.circle(logoX + 6.5, logoY + 6.5, 6.5, "F");
      pdf.setDrawColor(255, 255, 255);
      pdf.setLineWidth(0.55);
      [4.7, 6.5, 8.3].forEach((offset) => {
        pdf.line(
          logoX + 2.8,
          logoY + offset,
          logoX + 4.8,
          logoY + offset - 0.8,
        );
        pdf.line(
          logoX + 4.8,
          logoY + offset - 0.8,
          logoX + 7,
          logoY + offset + 0.8,
        );
        pdf.line(
          logoX + 7,
          logoY + offset + 0.8,
          logoX + 10.2,
          logoY + offset - 0.2,
        );
      });
      pdf.setFont("times", "normal");
      pdf.setFontSize(18);
      pdf.setTextColor(...green);
      pdf.text("elsewhere", logoX + 17, y + 10);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...muted);
      pdf.text("JOURNEY PASS", logoX + 17, y + 15);

      const statusText = String(status || "Confirmed").toUpperCase();
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      const statusWidth = Math.max(24, pdf.getTextWidth(statusText) + 8);
      const statusX = innerRight - statusWidth;
      pdf.setFillColor(237, 245, 238);
      pdf.setDrawColor(188, 212, 192);
      pdf.roundedRect(statusX, y + 6, statusWidth, 7, 3.5, 3.5, "FD");
      pdf.setTextColor(...green);
      pdf.text(statusText, statusX + statusWidth / 2, y + 10.5, { align: "center" });

      y += 20;
      pdf.setDrawColor(...border);
      pdf.line(card.x, y, card.x + card.width, y);

      const headingHeight = 30;
      pdf.setFillColor(...green);
      pdf.rect(card.x, y, card.width, headingHeight, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...lightGreen);
      pdf.text("TOUR PACKAGE", innerX, y + 7);
      pdf.setFont("times", "bold");
      pdf.setFontSize(20);
      pdf.setTextColor(255, 255, 255);
      pdf.text(pdfLines(pdf, booking.tourName || "Unnamed trip", innerWidth, 2), innerX, y + 15, {
        lineHeightFactor: 1.05,
      });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...lightGreen);
      pdf.text(booking.place || "Elsewhere trip", innerX, y + 25);
      y += headingHeight;

      if (packageData) {
        addPdfImage(pdf, packageData, card.x, y, card.width, coverHeight);
      } else {
        pdf.setFillColor(237, 245, 238);
        pdf.rect(card.x, y, card.width, coverHeight, "F");
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.setTextColor(...muted);
        pdf.text("Destination image unavailable", pageWidth / 2, y + 13, { align: "center" });
      }
      y += coverHeight;

      const routeHeight = 18;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...muted);
      pdf.text("DEPARTURE", innerX, y + 6);
      pdf.text("TRAVELERS", innerRight, y + 6, { align: "right" });
      pdf.setFont("times", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(...dark);
      pdf.text(formatDate(booking.tourDate), innerX, y + 13);
      pdf.text(formatGuests(booking), innerRight, y + 13, { align: "right" });
      pdf.setDrawColor(168, 185, 170);
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([1, 1], 0);
      pdf.line(pageWidth / 2 - 10, y + 9, pageWidth / 2 + 10, y + 9);
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([], 0);
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...muted);
      pdf.circle(pageWidth / 2 - 10, y + 9, 1.5, "FD");
      pdf.circle(pageWidth / 2 + 10, y + 9, 1.5, "FD");
      y += routeHeight;
      pdf.setDrawColor(...border);
      pdf.line(card.x, y, card.x + card.width, y);

      const detailValues = [
        ["TRAVELER", customerName],
        ["BOOKING REFERENCE", reference],
        ["PAYMENT STATUS", booking.paymentStatus || "Paid"],
        ["BOOKING STATUS", status],
      ];
      const detailWidth = innerWidth / detailValues.length;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...muted);
      detailValues.forEach(([label, value], index) => {
        const detailX = innerX + index * detailWidth;
        pdf.text(label, detailX, y + 6);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(index === 1 ? 6.5 : 8.5);
        pdf.setTextColor(...dark);
        pdf.text(pdfLines(pdf, value, detailWidth - 3), detailX, y + 12);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.5);
        pdf.setTextColor(...muted);
        pdf.setDrawColor(237, 240, 235);
        pdf.line(detailX, y + 16, detailX + detailWidth - 4, y + 16);
      });
      y += 19;

      pdf.setFillColor(247, 248, 243);
      pdf.roundedRect(innerX, y, innerWidth, 11, 2, 2, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...muted);
      pdf.text("TOTAL PAID", innerX + 4, y + 7);
      pdf.setFont("times", "bold");
      pdf.setFontSize(13.5);
      pdf.setTextColor(...green);
      pdf.text(formatPdfAmount(booking.amount), innerRight - 4, y + 7.5, { align: "right" });
      y += 14;

      if (booking.notes) {
        const noteLines = pdfLines(pdf, booking.notes, innerWidth - 10, 2);
        const noteHeight = 7 + noteLines.length * 3.2;
        pdf.setFillColor(251, 252, 249);
        pdf.rect(innerX, y, innerWidth, noteHeight, "F");
        pdf.setDrawColor(168, 185, 170);
        pdf.setLineWidth(1);
        pdf.line(innerX, y, innerX, y + noteHeight);
        pdf.setLineWidth(0.35);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.5);
        pdf.setTextColor(...muted);
        pdf.text("BOOKING NOTES", innerX + 4, y + 5);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        pdf.setTextColor(89, 99, 91);
        pdf.text(noteLines, innerX + 4, y + 9, { lineHeightFactor: 1.15 });
        y += noteHeight + 3;
      }

      if (visibleItinerary.length > 0) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.5);
        pdf.setTextColor(...muted);
        pdf.text("JOURNEY ITINERARY", innerX, y + 4);
        y += 6;

        const columnGap = 5;
        const columnWidth = (innerWidth - columnGap * 2) / 3;
        const rowHeight = 13;
        visibleItinerary.forEach((stop, index) => {
          const column = index % 3;
          const row = Math.floor(index / 3);
          const itemX = innerX + column * (columnWidth + columnGap);
          const itemY = y + row * rowHeight;
          const itemImage = itineraryImages[index];
          const textX = itemImage ? itemX + 16 : itemX;
          const textWidth = columnWidth - (itemImage ? 16 : 0);

          if (itemImage) addPdfImage(pdf, itemImage, itemX, itemY + 1, 14, 9);
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(6);
          pdf.setTextColor(...muted);
          pdf.text(`DAY ${stop.day || index + 1}`, textX, itemY + 4);
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(7.5);
          pdf.setTextColor(...dark);
          pdf.text(pdfLines(pdf, stop.landmark || "Itinerary stop", textWidth, 1), textX, itemY + 8);
          const schedule = stop.startTime && stop.endTime
            ? `${stop.startTime} - ${stop.endTime}`
            : stop.duration || "";
          if (schedule) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(6);
            pdf.setTextColor(...muted);
            pdf.text(pdfLines(pdf, schedule, textWidth, 1), textX, itemY + 11);
          }
          pdf.setDrawColor(237, 240, 235);
          pdf.line(itemX, itemY + rowHeight - 0.5, itemX + columnWidth, itemY + rowHeight - 0.5);
        });
        y += Math.ceil(visibleItinerary.length / 3) * rowHeight + 3;
        if (itinerary.length > visibleItinerary.length) {
          pdf.setFont("helvetica", "italic");
          pdf.setFontSize(6.5);
          pdf.setTextColor(...muted);
          pdf.text(`+ ${itinerary.length - visibleItinerary.length} more itinerary stop(s) in your booking`, innerX, y);
          y += 4;
        }
      }

      const tearTop = y + 1;
      pdf.setDrawColor(168, 185, 170);
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([2, 2], 0);
      pdf.line(card.x, tearTop, card.x + card.width, tearTop);
      pdf.line(card.x, tearTop + 18, card.x + card.width, tearTop + 18);
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([], 0);
      pdf.setFont("times", "bold");
      pdf.setFontSize(10.5);
      pdf.setTextColor(...green);
      pdf.text("Ready for the long way?", innerX, tearTop + 7);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(89, 99, 91);
      pdf.text("Present this pass and your booking reference at check-in.", innerX, tearTop + 12);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...muted);
      pdf.text("REFERENCE", innerRight - 34, tearTop + 6, { align: "center" });
      pdf.setFont("courier", "bold");
      pdf.setFontSize(10.5);
      pdf.setTextColor(...dark);
      pdf.text(`#${shortReference}`, innerRight - 17, tearTop + 12, { align: "center" });

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor(122, 123, 117);
      pdf.text(`Booked ${formatDate(booking.createdAt, "Booking date unavailable")}`, innerX, card.y + card.height - 5);
      pdf.text("elsewhere - travel with intention", innerRight, card.y + card.height - 5, { align: "right" });

      pdf.save(`elsewhere-ticket-${shortReference.toLowerCase()}.pdf`);
    } catch (downloadException) {
      console.error("Unable to create downloadable ticket PDF:", downloadException);
      setDownloadError("We could not create the PDF. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div
      className="print-ticket-shell fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#20231f]/55 p-4 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-ticket-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="print-ticket-content max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain sm:max-h-[calc(100vh-3rem)]">
        <div className="print-ticket-screen-only sticky top-0 z-20 mb-3 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-[#dfe7df] bg-[#f7f8f3]/95 p-3 shadow-sm backdrop-blur">
          {downloadError && (
            <p className="mr-auto text-xs font-medium text-[#a24a43]" role="alert">
              {downloadError}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#dfe7df] px-4 py-2 text-sm font-semibold text-[#59635b] hover:bg-white"
          >
            Close
          </button>
          <button
            type="button"
            onClick={downloadTicketPdf}
            disabled={packageLoading || isDownloading}
            className="rounded-full bg-[#315b47] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244936] disabled:cursor-wait disabled:opacity-60"
          >
            {packageLoading
              ? "Loading package..."
              : isDownloading
                ? "Creating PDF..."
                : "Download PDF"}
          </button>
        </div>

        <section className="print-ticket-document overflow-hidden rounded-3xl border border-[#dfe7df] bg-white shadow-2xl">
          <div className="p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-4 border-b border-[#e3e9e3] pb-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#dfe7df] bg-white p-1 shadow-sm">
                  <BrandMark className="h-full w-full" />
                </div>
                <div>
                  <p className="font-serif text-2xl leading-none tracking-[-0.5px] text-[#315b47]">
                    elsewhere
                  </p>
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[1.5px] text-[#71866f]">
                    Travel ticket
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-start rounded-full border border-[#dfe7df] bg-[#f7f8f3] px-3 py-2 sm:self-auto">
                <span className="h-2 w-2 rounded-full bg-[#4d9b68]" />
                <span className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#315b47]">
                  {status}
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-col justify-between gap-4 border-b border-dashed border-[#cfd9cf] pb-7 sm:flex-row sm:items-end">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  Your next elsewhere
                </p>
                <h1
                  id="print-ticket-title"
                  className="mt-2 max-w-xl font-serif text-4xl leading-tight tracking-[-1px] text-[#20231f]"
                >
                  {isCompleted ? "Your trip ticket" : "Your trip is confirmed"}
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-[#686b64]">
                  {isCompleted
                    ? "Keep this ticket as a record of your completed journey."
                    : "Present this ticket and your booking reference when you arrive."}
                </p>
              </div>
              <div className="shrink-0 sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#71866f]">
                  Reference
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tracking-wide text-[#315b47]">
                  #{shortReference}
                </p>
              </div>
            </div>

            <div className="print-ticket-hero relative mt-7 overflow-hidden rounded-3xl bg-[#315b47] p-5 text-white sm:p-7">
              <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full border-[18px] border-white/10" />
              <div className="pointer-events-none absolute -bottom-20 right-16 h-36 w-36 rounded-full border-[12px] border-[#cfe0cf]/10" />
              <div className="relative z-10 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)] sm:items-stretch">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#cfe0cf]">
                    Tour package
                  </p>
                  <h2 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">
                    {booking.tourName || "Unnamed trip"}
                  </h2>
                  <p className="mt-3 flex items-center gap-2 text-sm text-[#dce9dc]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#cfe0cf]" />
                    {booking.place || "Elsewhere trip"}
                  </p>
                </div>
                <div className="flex flex-col gap-3 border-t border-white/20 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                  {packageImage ? (
                    <img
                      src={packageImage}
                      alt={tourPackage?.imageAlt || booking.place || booking.tourName || "Tour destination"}
                      className="h-32 w-full rounded-2xl object-cover sm:h-36"
                    />
                  ) : null}
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#cfe0cf]">
                      Travel date
                    </p>
                    <p className="mt-1 max-w-36 font-serif text-xl leading-tight">
                      {formatDate(booking.tourDate)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <TicketDetail label="Traveler">{customerName}</TicketDetail>
              <TicketDetail label="Travelers">{formatGuests(booking)}</TicketDetail>
              <TicketDetail label="Booking reference">
                <span className="font-mono text-xs">{reference}</span>
              </TicketDetail>
              <TicketDetail label="Payment status">
                {booking.paymentStatus || "Paid"}
              </TicketDetail>
              <TicketDetail label="Total paid">
                {peso.format(Number(booking.amount || 0))}
              </TicketDetail>
              <TicketDetail label="Booking status">{status}</TicketDetail>
            </div>

            {booking.notes && (
              <div className="mt-6 rounded-xl border border-[#e3e9e3] bg-[#fbfcf9] px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#71866f]">
                  Booking notes
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[#59635b]">
                  {booking.notes}
                </p>
              </div>
            )}

            {itinerary.length > 0 && (
              <div className="mt-6 rounded-2xl border border-[#e3e9e3] bg-[#fbfcf9] p-4 sm:p-5">
                <div className="flex items-end justify-between gap-3 border-b border-[#e3e9e3] pb-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#71866f]">
                      Your journey
                    </p>
                    <h3 className="mt-1 font-serif text-2xl text-[#20231f]">Package itinerary</h3>
                  </div>
                  <span className="text-xs text-[#7a7b75]">{itinerary.length} stop{itinerary.length === 1 ? "" : "s"}</span>
                </div>
                <div className="mt-3 space-y-2">
                  {itinerary.map((stop, index) => (
                    <div key={`${stop.day || "day"}-${stop.landmark || index}-${index}`} className="flex items-center gap-3 rounded-xl border border-[#e3e9e3] bg-white p-2.5">
                      {stop.image && <img src={stop.image} alt="" className="h-12 w-16 shrink-0 rounded-lg object-cover" loading="lazy" />}
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[1.2px] text-[#71866f]">Day {stop.day || index + 1}</p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-[#20231f]">{stop.landmark || "Itinerary stop"}</p>
                        {(stop.startTime || stop.endTime || stop.duration) && <p className="mt-0.5 text-xs text-[#7a7b75]">{stop.startTime && stop.endTime ? `${stop.startTime}–${stop.endTime}` : stop.duration}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-col gap-4 border-t border-dashed border-[#cfd9cf] pt-5 text-xs text-[#7a7b75] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <BrandMark className="h-7 w-7 shrink-0" />
                <span>Booked {formatDate(booking.createdAt, "Booking date unavailable")}</span>
              </div>
              <span className="font-medium text-[#59635b]">
                Keep this ticket for your records.
              </span>
            </div>
          </div>
        </section>

        <article className="print-ticket-print-only">
          <div className="print-pass-top">
            <div className="print-pass-brand">
              <BrandMark className="print-pass-logo" />
              <div>
                <p className="print-pass-brand-name">elsewhere</p>
                <p className="print-pass-brand-tag">Journey pass</p>
              </div>
            </div>
            <div className="print-pass-status">{status}</div>
          </div>

          <div className="print-pass-heading">
            <p>Tour package</p>
            <h1>{booking.tourName || "Unnamed trip"}</h1>
            <span>{booking.place || "Elsewhere trip"}</span>
          </div>

          {packageImage && (
            <img
              src={packageImage}
              alt={tourPackage?.imageAlt || booking.place || booking.tourName || "Tour destination"}
              className="print-pass-cover"
            />
          )}

          <div className="print-pass-route">
            <div className="print-pass-route-stop">
              <span>Departure</span>
              <strong>{formatDate(booking.tourDate)}</strong>
            </div>
            <div className="print-pass-route-line" aria-hidden="true" />
            <div className="print-pass-route-stop print-pass-route-stop-end">
              <span>Travelers</span>
              <strong>{formatGuests(booking)}</strong>
            </div>
          </div>

          <div className="print-pass-details">
            <div className="print-pass-detail">
              <span>Traveler</span>
              <strong>{customerName}</strong>
            </div>
            <div className="print-pass-detail">
              <span>Booking reference</span>
              <strong className="print-pass-mono">{reference}</strong>
            </div>
            <div className="print-pass-detail">
              <span>Payment status</span>
              <strong>{booking.paymentStatus || "Paid"}</strong>
            </div>
            <div className="print-pass-detail">
              <span>Booking status</span>
              <strong>{status}</strong>
            </div>
          </div>

          <div className="print-pass-total">
            <span>Total paid</span>
            <strong>{peso.format(Number(booking.amount || 0))}</strong>
          </div>

          {booking.notes && (
            <div className="print-pass-note">
              <span>Booking notes</span>
              <p>{booking.notes}</p>
            </div>
          )}

          {itinerary.length > 0 && (
            <section className="print-pass-itinerary">
              <div className="print-pass-section-label">Journey itinerary</div>
              <div className="print-pass-itinerary-list">
                {itinerary.map((stop, index) => (
                  <div key={`${stop.day || "day"}-${stop.landmark || index}-${index}`} className="print-pass-itinerary-item">
                    {stop.image && <img src={stop.image} alt="" className="print-pass-itinerary-image" />}
                    <div className="print-pass-itinerary-copy">
                      <span>Day {stop.day || index + 1}</span>
                      <strong>{stop.landmark || "Itinerary stop"}</strong>
                      {(stop.startTime || stop.endTime || stop.duration) && <small>{stop.startTime && stop.endTime ? `${stop.startTime}–${stop.endTime}` : stop.duration}</small>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="print-pass-tear">
            <div className="print-pass-tear-copy">
              <strong>Ready for the long way?</strong>
              <p>Present this pass and your booking reference at check-in.</p>
            </div>
            <div className="print-pass-reference">
              <span>Reference</span>
              <strong>#{shortReference}</strong>
            </div>
          </div>

          <footer className="print-pass-footer">
            <span>Booked {formatDate(booking.createdAt, "Booking date unavailable")}</span>
            <span>elsewhere · travel with intention</span>
          </footer>
        </article>
      </div>
    </div>
  );
}

export default PrintableTicket;
