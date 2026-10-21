import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import ProfileSettings from "../../components/common/ProfileSettings.jsx";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { auth } from "../../services/firebase/firebase.js";

function CustomerProfile() {
  const [user, setUser] = useState(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  return (
    <div className="min-h-screen bg-[#fcfaf6] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20 lg:px-14">
        <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          Your account
        </p>
        <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
          Traveler profile
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#7a7b75]">
          Keep your contact details current so we can reach you about your trips.
        </p>
        {user === undefined ? (
          <div
            className="mt-10 rounded-2xl border border-[#e3e9e3] bg-white px-6 py-14 text-center text-sm text-[#7a8780]"
            role="status"
          >
            Loading your profile...
          </div>
        ) : user ? (
          <div className="mt-10">
            <ProfileSettings user={user} embedded />
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
            <h2 className="font-serif text-2xl">Sign in to manage your profile</h2>
            <p className="mt-2 text-sm text-[#7a7b75]">
              Your account details are available after you sign in.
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
        )}
      </main>
      <Footer />
    </div>
  );
}

export default CustomerProfile;
