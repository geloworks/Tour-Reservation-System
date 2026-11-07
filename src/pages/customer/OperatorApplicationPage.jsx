import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { auth, db } from "../../services/firebase/firebase.js";
import {
  prepareOperatorApplicationDocument,
  submitOperatorApplication,
  updateOperatorApplicationDocuments,
  uploadOperatorApplicationDocument,
} from "../../services/operatorApplications.js";

const fields = [
  {
    name: "businessName",
    label: "Business or operator name",
    placeholder: "Your business or public-facing name",
    maxLength: 120,
  },
  {
    name: "phone",
    label: "Contact number",
    placeholder: "Your best contact number",
    maxLength: 40,
  },
  {
    name: "location",
    label: "Operating location",
    placeholder: "City, region, or destinations you serve",
    maxLength: 160,
  },
  {
    name: "experience",
    label: "Tourism or guiding experience",
    placeholder: "For example, 3 years leading local tours",
    maxLength: 120,
  },
];

function OperatorApplicationPage() {
  const [user, setUser] = useState(undefined);
  const [profileState, setProfileState] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingDocuments, setIsUpdatingDocuments] = useState(false);
  const [error, setError] = useState("");
  const [documentUpdateError, setDocumentUpdateError] = useState("");
  const [documentsUpdated, setDocumentsUpdated] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) {
      return undefined;
    }
    return onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) =>
        setProfileState({
          uid: user.uid,
          profile: snapshot.exists() ? snapshot.data() : null,
        }),
      (snapshotError) => {
        console.error("Unable to load operator application status:", snapshotError);
        setError("We could not load your account status.");
      },
    );
  }, [user]);

  async function uploadApplicationDocuments(form) {
    const validIdFile = form.get("validIdDocument");
    const businessPermitFile = form.get("businessPermitDocument");
    const [preparedValidIdFile, preparedBusinessPermitFile] = await Promise.all([
      prepareOperatorApplicationDocument(validIdFile, "validIdDocument"),
      prepareOperatorApplicationDocument(
        businessPermitFile,
        "businessPermitDocument",
      ),
    ]);
    const [validIdDocument, businessPermitDocument] = await Promise.all([
      uploadOperatorApplicationDocument(user, preparedValidIdFile, "validIdDocument"),
      uploadOperatorApplicationDocument(
        user,
        preparedBusinessPermitFile,
        "businessPermitDocument",
      ),
    ]);
    return { validIdDocument, businessPermitDocument };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const application = Object.fromEntries(
      fields.map(({ name }) => [name, String(form.get(name) || "").trim()]),
    );
    application.description = String(form.get("description") || "").trim();

    try {
      setIsSubmitting(true);
      const documents = await uploadApplicationDocuments(form);
      await submitOperatorApplication(user, {
        ...application,
        ...documents,
      });
      setSubmitted(true);
      formElement.reset();
    } catch (submitError) {
      console.error("Unable to submit tour operator application:", submitError);
      setError(submitError.message || "We could not submit your application.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDocumentUpdate(event) {
    event.preventDefault();
    setDocumentUpdateError("");
    setDocumentsUpdated(false);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      setIsUpdatingDocuments(true);
      const documents = await uploadApplicationDocuments(form);
      await updateOperatorApplicationDocuments(user, documents);
      setDocumentsUpdated(true);
      formElement.reset();
    } catch (updateError) {
      console.error("Unable to update operator application attachments:", updateError);
      setDocumentUpdateError(
        updateError.message || "We could not update your attachments.",
      );
    } finally {
      setIsUpdatingDocuments(false);
    }
  }

  const profile =
    user && profileState?.uid === user.uid ? profileState.profile : null;
  const role = String(profile?.role || "").trim().toLowerCase();
  const isOperator = ["tour operator", "tour_operator", "operator", "staff"].includes(role);
  const applicationStatus = profile?.operatorApplicationStatus;

  return (
    <div className="min-h-screen bg-[#fcfaf6] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-5 py-14 sm:px-8 sm:py-20 lg:px-14">
        <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          Host with elsewhere
        </p>
        <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
          Become a tour operator
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#7a7b75]">
          Share your local knowledge and create thoughtful trips for travelers.
          Our team reviews every application before granting operator access.
        </p>

        {user === undefined ? (
          <div
            className="mt-10 rounded-2xl border border-[#e3e9e3] bg-white px-6 py-14 text-center text-sm text-[#7a8780]"
            role="status"
          >
            Checking your account...
          </div>
        ) : !user ? (
          <div className="mt-10 rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
            <h2 className="font-serif text-2xl">Sign in to apply</h2>
            <p className="mt-2 text-sm text-[#7a7b75]">
              Create a traveler account or sign in before applying to host tours.
            </p>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("open-auth", { detail: { mode: "login" } }),
                )
              }
              className="mt-5 rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white hover:bg-[#244936]"
            >
              Log in
            </button>
          </div>
        ) : !profile ? (
          <div className="mt-10 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]" role="alert">
            {error || "Your account profile is unavailable. Please try again later."}
          </div>
        ) : isOperator ? (
          <div className="mt-10 rounded-2xl border border-[#cfe2d2] bg-white p-6 sm:p-8">
            <h2 className="font-serif text-2xl">You’re a tour operator</h2>
            <p className="mt-2 text-sm leading-6 text-[#686b64]">
              Your operator access is active. Open your workspace to manage tour packages and booking requests.
            </p>
            <Link
              to="/staff"
              className="mt-5 inline-flex rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
            >
              Open operator workspace
            </Link>
          </div>
        ) : applicationStatus === "Pending" && !submitted ? (
          <div className="mt-10 rounded-2xl border border-[#e3e9e3] bg-white p-6 sm:p-8">
            <h2 className="font-serif text-2xl">Application under review</h2>
            <p className="mt-2 text-sm leading-6 text-[#686b64]">
              Your application has been sent to an administrator. We’ll update this status when a decision is made.
            </p>
            <div className="mt-6 rounded-xl border border-[#e3e9e3] bg-[#fcfaf6] p-5">
              <h3 className="font-semibold text-[#394d3d]">Add or replace attachments</h3>
              <p className="mt-1 text-sm leading-6 text-[#686b64]">
                If your application was submitted before the required files were added, upload them here so the administrator can review them.
              </p>
              <form onSubmit={handleDocumentUpdate} className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-[#394d3d]">
                    Valid ID image
                    <input
                      name="validIdDocument"
                      type="file"
                      accept="image/*"
                      required
                      className="mt-2 block w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal file:mr-3 file:rounded-full file:border-0 file:bg-[#e8f0e8] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#315b47]"
                    />
                    <span className="mt-1 block text-xs font-normal leading-5 text-[#7a7b75]">
                      Images are compressed automatically. Original image must be 5 MB or smaller.
                    </span>
                  </label>
                  <label className="block text-sm font-semibold text-[#394d3d]">
                    Business permit image
                    <input
                      name="businessPermitDocument"
                      type="file"
                      accept="image/*"
                      required
                      className="mt-2 block w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal file:mr-3 file:rounded-full file:border-0 file:bg-[#e8f0e8] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#315b47]"
                    />
                    <span className="mt-1 block text-xs font-normal leading-5 text-[#7a7b75]">
                      Upload an image of your business permit. Images are compressed automatically; the original must be 5 MB or smaller.
                    </span>
                  </label>
                </div>
                {documentsUpdated && (
                  <p role="status" className="rounded-lg bg-[#edf5ee] px-3 py-2 text-sm text-[#315b47]">
                    Attachments updated. The administrator can now open them from the host application.
                  </p>
                )}
                {documentUpdateError && (
                  <p role="alert" className="rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]">
                    {documentUpdateError}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isUpdatingDocuments}
                    aria-disabled={isUpdatingDocuments}
                    aria-busy={isUpdatingDocuments}
                    className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Save attachments
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : submitted ? (
          <div className="mt-10 rounded-2xl border border-[#cfe2d2] bg-white p-6 sm:p-8" role="status">
            <h2 className="font-serif text-2xl">Application submitted</h2>
            <p className="mt-2 text-sm leading-6 text-[#686b64]">
              Thanks for applying. An administrator will review your information before operator access is granted.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-10 space-y-5 rounded-2xl border border-[#e3e9e3] bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.name} className="block text-sm font-semibold text-[#394d3d]">
                  {field.label}
                  <input
                    name={field.name}
                    placeholder={field.placeholder}
                    maxLength={field.maxLength}
                    required
                    className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-[#fcfaf6] px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                  />
                </label>
              ))}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#394d3d]">
                Valid ID image
                <input
                  name="validIdDocument"
                  type="file"
                  accept="image/*"
                  required
                  className="mt-2 block w-full rounded-xl border border-[#dfe7df] bg-[#fcfaf6] px-4 py-3 text-sm font-normal file:mr-3 file:rounded-full file:border-0 file:bg-[#e8f0e8] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#315b47]"
                />
                <span className="mt-1 block text-xs font-normal leading-5 text-[#7a7b75]">
                  Images are compressed automatically. Original image must be 5 MB or smaller.
                </span>
              </label>
              <label className="block text-sm font-semibold text-[#394d3d]">
                Business permit image
                <input
                  name="businessPermitDocument"
                  type="file"
                  accept="image/*"
                  required
                  className="mt-2 block w-full rounded-xl border border-[#dfe7df] bg-[#fcfaf6] px-4 py-3 text-sm font-normal file:mr-3 file:rounded-full file:border-0 file:bg-[#e8f0e8] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#315b47]"
                />
                <span className="mt-1 block text-xs font-normal leading-5 text-[#7a7b75]">
                  Upload an image of your business permit. Images are compressed automatically; the original must be 5 MB or smaller.
                </span>
              </label>
            </div>
            <label className="block text-sm font-semibold text-[#394d3d]">
              Tell us about the tours you want to offer
              <textarea
                name="description"
                rows="5"
                maxLength="2000"
                placeholder="Describe your tours, audience, and what makes your local experience special."
                required
                className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-[#fcfaf6] px-4 py-3 font-normal outline-none focus:border-[#315b47]"
              />
            </label>
            <p className="text-xs leading-5 text-[#7a7b75]">
              Submitting this form does not grant operator access. An administrator must approve your application.
            </p>
            {error && (
              <p role="alert" className="rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                aria-disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="rounded-full bg-[#315b47] px-6 py-3 text-sm font-semibold text-white hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Submit application
              </button>
            </div>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default OperatorApplicationPage;
