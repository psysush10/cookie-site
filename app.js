const SHOPIFY_CLIENT_ID = "2619e33e3542c2a2e7e1431c6ac7edaf";
const SHOPIFY_AUTHORIZATION_ENDPOINT = "https://shopify.com/authentication/75827249230/oauth/authorize";
const REDIRECT_URI = "https://github.yourcookie.site/auth/callback.html";
const ZENDESK_TOKEN_URL = "https://auth.yourcookie.site/api/zendesk/token";
const SESSION_ME_URL = "https://auth.yourcookie.site/api/session/me";
const LOGOUT_URL = "https://auth.yourcookie.site/api/session/logout";
const AUTH0_CLIENT_ID = "jbn9iveVlVrpVQbizSrbQTxmT80IAkfp";
const AUTH0_DOMAIN = "dev-cookie-co-site.us.auth0.com";

// DOM Elements
const loginButton = document.getElementById("shopify-login");
const oktaLoginButton = document.getElementById("okta-login");
const logoutBtn = document.getElementById("logout-btn");
const status = document.getElementById("status");
const userSessionDiv = document.getElementById("user-session");
const userDisplayName = document.getElementById("user-display-name");

// Helper Functions
function randomString(length = 64) {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function createCodeChallenge(codeVerifier) {
  const data = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// 1. Shopify OAuth Flow Initialization
async function loginWithShopify() {
  try {
    if (status) status.textContent = "Redirecting to Shopify...";

    const state = randomString(32);
    const nonce = randomString(32);
    const codeVerifier = randomString(64);
    const codeChallenge = await createCodeChallenge(codeVerifier);

    sessionStorage.setItem("shopify_state", state);
    sessionStorage.setItem("shopify_nonce", nonce);
    sessionStorage.setItem("shopify_code_verifier", codeVerifier);

    const authorizationUrl = new URL(SHOPIFY_AUTHORIZATION_ENDPOINT);
    authorizationUrl.searchParams.set("client_id", SHOPIFY_CLIENT_ID);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    authorizationUrl.searchParams.set("scope", "openid email customer-account-api:full");
    authorizationUrl.searchParams.set("state", state);
    authorizationUrl.searchParams.set("nonce", nonce);
    authorizationUrl.searchParams.set("code_challenge", codeChallenge);
    authorizationUrl.searchParams.set("code_challenge_method", "S256");

    window.location.href = authorizationUrl.toString();
  } catch (error) {
    console.error("Shopify login failed:", error);
    if (status) status.textContent = "Unable to start Shopify login.";
  }
}

// 2. Zendesk Web Widget Callback Integration
function authenticateZendesk() {
  if (typeof zE !== "function") return;
  
  zE("messenger", "loginUser", function (callback) {
    fetch(ZENDESK_TOKEN_URL, { credentials: "include" })
      .then(response => {
        if (!response.ok) throw new Error("Unable to obtain Zendesk token.");
        return response.json();
      })
      .then(data => callback(data.token))
      .catch(error => {
        console.error("Zendesk authentication failed:", error);
      });
  });
}


//3. Okta Oauth Flow 
async function loginWithAuth0() {
  const state = randomString(32);
  const codeVerifier = randomString(64);
  const codeChallenge = await createCodeChallenge(codeVerifier);

  sessionStorage.setItem("auth0_state", state);
  sessionStorage.setItem("auth0_code_verifier", codeVerifier);
  sessionStorage.setItem("auth_provider", "okta");

  const authUrl = new URL(`https://${AUTH0_DOMAIN}/authorize`);
  authUrl.searchParams.set("client_id", AUTH0_CLIENT_ID);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authUrl.searchParams.set("scope", "openid profile email");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  window.location.href = authUrl.toString();
}

// 4. Initialize Page UI & Event Listeners
document.addEventListener("DOMContentLoaded", async () => {
  // Attach Login Event
  if (loginButton) {
    loginButton.addEventListener("click", loginWithShopify);
  }

  if(oktaLoginButton) {
    oktaLoginButton.addEventListener("click",loginWithAuth0);
  }

  // Attach Logout Event
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        if (status) status.textContent = "Logging out...";
        
        // Revoke server session
        await fetch(LOGOUT_URL, {
          method: "POST",
          credentials: "include"
        });

        // Revoke Zendesk widget session
        if (typeof zE === "function") {
          zE("messenger", "logoutUser");
        }

        console.log("[Auth] Session fully revoked.");
        window.location.reload();
      } catch (err) {
        console.error("[Logout Error]:", err);
        if (status) status.textContent = "Logout failed.";
      }
    });
  }

  // Check Active Session State
  try {
    const res = await fetch(SESSION_ME_URL, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      if (data.authenticated && data.identity) {
        if (loginButton) loginButton.style.display = "none";
        if (userSessionDiv) userSessionDiv.style.display = "block";
        if (userDisplayName) userDisplayName.textContent = data.identity.name || data.identity.email;
        if (status) status.textContent = `Authenticated via ${data.identity.provider}`;
      }
    }
  } catch (err) {
    console.error("[Session Check Error]:", err);
  }

  // Initialize Zendesk Messenger Callback
  authenticateZendesk();
});