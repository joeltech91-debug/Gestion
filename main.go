package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/joho/godotenv"
)

func main() {
	// En production, les variables sont généralement injectées par l'hébergeur.
	// Le fichier .env reste facultatif pour le développement local.
	_ = godotenv.Load()

	if err := initDatabase(); err != nil {
		fmt.Printf("Initialisation de la base centrale impossible : %v\\n", err)
		os.Exit(1)
	}

	r := chi.NewRouter()

	// API : déclarer les routes avant le fallback du frontend.
	r.Post("/users/inscription", inscription)
	r.Post("/users/database", saveDatabase)
	r.Post("/users/connexion", connexion)
	r.Get("/auth/google/config", googleConfig)
	r.Post("/auth/google", googleConnexion)
	r.Post("/users/admins/connexion", connexionAdmin)
	r.Post("/users/update", update)

	r.Route("/protected", func(r chi.Router) {
		r.Use(AuthMiddleware)
		r.Get("/data", dataOnly)
		r.Get("/database/status", databaseStatus)
		r.Get("/colonnes", recuperationColonnes)
		r.Get("/data/tables", receiveTable)
		r.Get("/verifyDate", verifyLimitedate)
	})
	r.With(AdminMiddleware).Get("/protected/data/admin", dataAmins)
	r.With(AdminMiddleware).Post("/protected/data/admin/delete", deleteUser)
	r.With(AdminMiddleware).Post("/protected/data/acivate", active)

	// Sert le build Vite/React situé dans ./dist, y compris les routes SPA.
	r.Handle("/*", http.HandlerFunc(serveFrontend))

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	addr := ":" + port
	fmt.Printf("Serveur démarré sur %s\n", addr)
	if err := http.ListenAndServe(addr, r); err != nil {
		fmt.Printf("Erreur lors du lancement : %v\n", err)
	}
}

func serveFrontend(w http.ResponseWriter, r *http.Request) {
	const distDir = "dist"

	// Nettoyer le chemin pour empêcher toute sortie du dossier dist.
	relativePath := strings.TrimPrefix(filepath.Clean("/"+r.URL.Path), string(filepath.Separator))
	filePath := filepath.Join(distDir, relativePath)

	if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
		if filepath.Clean(filePath) == filepath.Clean(filepath.Join(distDir, "index.html")) {
			serveIndexWithGoogle(w, r, filePath)
		} else {
			http.ServeFile(w, r, filePath)
		}
		return
	}

	indexPath := filepath.Join(distDir, "index.html")
	if _, err := os.Stat(indexPath); err != nil {
		http.NotFound(w, r)
		return
	}
	serveIndexWithGoogle(w, r, indexPath)
}

func serveIndexWithGoogle(w http.ResponseWriter, r *http.Request, indexPath string) {
	content, err := os.ReadFile(indexPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	const googleScript = `<script>
(function () {
  function setupGoogleLogin() {
    var path = window.location.pathname;
    var isSignup = /\/(inscription|register|signup)\/?$/.test(path);
    if (!isSignup && !/\/(connexion|login)\/?$/.test(path)) return;
    var form = document.querySelector(".auth-form");
    if (!form || document.getElementById("google-signin")) return;
    var holder = document.createElement("div");
    holder.id = "google-signin";
    holder.style.cssText = "display:flex;justify-content:center;margin:18px 0";
    var separator = document.createElement("p");
    separator.textContent = "Ou " + (isSignup ? "créer un compte" : "se connecter") + " avec";
    separator.style.cssText = "text-align:center;color:#777;margin:12px 0";
    var submit = form.querySelector('button[type="submit"]');
    if (submit) { form.insertBefore(separator, submit); form.insertBefore(holder, submit); }
    fetch("/auth/google/config", {credentials:"same-origin"}).then(function (res) {
      if (!res.ok) throw new Error("Google non configuré");
      return res.json();
    }).then(function (config) {
      var script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = function () {
        google.accounts.id.initialize({
          client_id: config.clientId,
          callback: function (response) {
            fetch("/auth/google", {
              method:"POST", headers:{"Content-Type":"application/json"},
              credentials:"same-origin", body:JSON.stringify({credential:response.credential})
            }).then(function (res) {
              if (!res.ok) return res.text().then(function (message) { throw new Error(message); });
              return res.json();
            }).then(function (result) { window.location.href = result.redirect || "/dashboard"; })
              .catch(function (error) { alert(error.message || "Connexion Google impossible"); });
          }
        });
        google.accounts.id.renderButton(holder, {theme:"outline",size:"large",shape:"rectangular",text:isSignup ? "signup_with" : "signin_with",width:280});
      };
      document.head.appendChild(script);
    }).catch(function (error) { console.warn(error); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupGoogleLogin);
  else setupGoogleLogin();
  var observer = new MutationObserver(setupGoogleLogin);
  observer.observe(document.documentElement, {childList:true,subtree:true});
  setTimeout(function(){ observer.disconnect(); }, 10000);
})();
</script>`;
	const sessionScript = `<script>
(function () {
  var requestNumber = 0, refreshTimer = null;
  function applySessionState(connected) {
    var nav = document.querySelector(".nav-menu");
    if (nav) {
      var link = nav.querySelector('a[data-auth-link="true"]') || Array.from(nav.querySelectorAll("a")).find(function(a){return /^(Connexion|Connecté)$/.test(a.textContent.trim());});
      if (link) {
        link.dataset.authLink = "true";
        var label = connected ? "Connecté" : "Connexion";
        if (link.textContent.trim() !== label) link.textContent = label;
        var target = connected ? "/dashboard" : "/connexion";
        if (link.getAttribute("href") !== target) link.setAttribute("href", target);
        if (connected) { link.style.setProperty("color","#16a34a","important"); link.style.setProperty("font-weight","700"); }
        else { link.style.removeProperty("color"); link.style.removeProperty("font-weight"); }
        link.classList.toggle("auth-connected",connected);
      }
    }
    if (location.pathname === "/" || location.pathname === "") {
      document.querySelectorAll("button.btn-primary, a.btn-primary").forEach(function(button){
        if (/créer (mon )?compte|commencer dès maintenant|vous êtes déjà connecté/i.test(button.textContent)) {
          if (connected) {
            button.disabled=true; button.setAttribute("aria-disabled","true"); button.title="Vous êtes déjà connecté";
            button.style.opacity="0.55"; button.style.cursor="not-allowed"; button.style.pointerEvents="none";
            if (!/déjà connecté/i.test(button.textContent)) button.textContent="Vous êtes déjà connecté";
            button.onclick=function(event){event.preventDefault();};
            if(button.tagName==="A") button.removeAttribute("href");
          } else {
            button.disabled=false; button.removeAttribute("aria-disabled"); button.removeAttribute("title");
            button.style.opacity=""; button.style.cursor=""; button.style.pointerEvents=""; button.onclick=null;
          }
        }
      });
    }
  }
  function checkSession(){
    var id=++requestNumber;
    fetch("/protected/database/status",{credentials:"same-origin",cache:"no-store"})
      .then(function(response){if(id===requestNumber) applySessionState(response.ok);})
      .catch(function(){if(id===requestNumber) applySessionState(false);});
  }
  function scheduleCheck(){if(refreshTimer) clearTimeout(refreshTimer);refreshTimer=setTimeout(checkSession,300);}
  checkSession(); setInterval(checkSession,4000);
  var nav=document.querySelector(".nav-menu");
  if(nav) new MutationObserver(scheduleCheck).observe(nav,{childList:true,subtree:true});
  window.addEventListener("pageshow",checkSession);
})();
</script>`;
	html := strings.Replace(string(content), "</head>", `<style>.nav-menu a.auth-connected{color:#16a34a!important;font-weight:700!important}.home>section{box-sizing:border-box;margin:28px auto!important;padding:30px clamp(20px,4vw,44px)!important;border:1px solid #dce5ef;border-radius:18px;background:#fff;box-shadow:0 8px 26px rgba(15,23,42,.07)}.home>.hero{background:linear-gradient(135deg,#f0fdf4,#eff6ff);border-color:#bbf7d0}.home>.features{background:#f8fafc}.home>.beta{background:#f8fbff;border-color:#bfdbfe}.home>.database-info{background:#f7fdf9;border-color:#bbf7d0}.home>.cta{background:linear-gradient(135deg,#eff6ff,#f0fdf4);border-color:#bfdbfe;text-align:center}.home>section h2{margin-top:0;color:#12304a}.home>section p,.home>section li{line-height:1.75}.home .faq-section{background:#fffaf2;border-color:#fed7aa}.home .faq-section details{margin:12px 0;padding:15px 18px;border:1px solid #e5e7eb;border-radius:12px;background:#fff}.home .faq-section summary{cursor:pointer;font-weight:700;color:#17324d}.home .faq-section details p{margin:12px 0 0}@media(max-width:640px){.home>section{margin:18px 12px!important;padding:22px 18px!important}}</style>`+"</head>", 1)
	html := strings.Replace(string(content), "</body>", googleScript+"</body>", 1)
	html = strings.Replace(html, "</body>", sessionScript+"</body>", 1)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(html))
}
