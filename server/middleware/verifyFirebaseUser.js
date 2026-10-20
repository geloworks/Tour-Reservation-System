function verifyFirebaseUser(admin) {
  return async function firebaseAuthentication(request, response, next) {
    const authorization = request.headers.authorization || "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : "";

    if (!token) {
      return response.status(401).json({ error: "Sign-in is required." });
    }

    try {
      request.firebaseUser = await admin.auth().verifyIdToken(token);
      return next();
    } catch (error) {
      console.error("Unable to verify Firebase ID token:", error.message);
      return response
        .status(401)
        .json({ error: "Your session is invalid or expired." });
    }
  };
}

module.exports = verifyFirebaseUser;
