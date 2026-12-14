# syntax=docker/dockerfile:1
# =============================================================================
# MMOS terminal: parodija Linux terminala kao statična web stranica u nginxu.
#
# Autor:    Gabriel Smolic
# Kolegij:  Mrežni i mobilni operacijski sustavi (FIDIT, Sveučilište u Rijeci),
#           1. seminarski rad
#
# Build:    docker build --build-arg APP_VERSION=1.0.0 -t mmos-terminal:1.0.0 .
# Pokretanje: docker run -d -p 8080:8080 mmos-terminal:1.0.0
#           i otvoriti http://localhost:8080
# =============================================================================

# Bazna slika: službeni nginx tima NGINX, varijanta "unprivileged".
#  - alpine:        mala slika
#  - unprivileged:  nginx radi kao korisnik nginx (UID 101), ne kao root,
#                   i zato sluša na portu 8080 (portovi ispod 1024 traže root)
#  - verzija je fiksirana (nginx 1.30.6, Alpine 3.24) da svaki build da isto
FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24

# Verzija aplikacije. Zadaje se pri buildu (--build-arg APP_VERSION=1.0.0),
# a terminal je prikazuje u naredbi `uname -a`.
ARG APP_VERSION=dev

# Metapodaci slike po OCI standardu (vide se s `docker inspect`).
LABEL org.opencontainers.image.title="mmos-terminal" \
      org.opencontainers.image.description="Parodija Linux terminala u browseru: smiješne naredbe, lažni datotečni sustav i Docker parodija sa studijima FIDIT-a." \
      org.opencontainers.image.authors="Gabriel Smolic" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.base.name="nginxinc/nginx-unprivileged:1.30.6-alpine3.24"

# Varijable okoline koje čita skripta 40-mmos-env.sh pri pokretanju kontejnera:
#  - APP_VERSION:    verzija iz builda (vidi ARG gore)
#  - MMOS_LOCATION:  "local" ili "azure"; naredba `whereami` po njoj zna gdje radi.
#                    Na Azureu se postavlja na "azure", slika ostaje ista.
ENV APP_VERSION=${APP_VERSION} \
    MMOS_LOCATION=local

# Konfiguracija nginxa: port 8080, sigurnosna zaglavlja, /env.json.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Skripta koju nginx-ova ulazna točka pokrene prije starta nginxa
# (sve izvršne .sh datoteke iz /docker-entrypoint.d/). Generira /env.json.
COPY --chmod=755 docker/40-mmos-env.sh /docker-entrypoint.d/40-mmos-env.sh

# Sama web aplikacija: HTML, CSS, JavaScript i podaci o predmetima.
COPY index.html style.css /usr/share/nginx/html/
COPY js/ /usr/share/nginx/html/js/
COPY data/ /usr/share/nginx/html/data/

# Dokumentira port na kojem kontejner sluša (mapira se s -p 8080:8080).
EXPOSE 8080

# Docker svakih 30 s provjerava odgovara li stranica. Stanje se vidi u `docker ps`.
# wget je dio BusyBoxa u Alpineu, pa ne treba ništa doinstalirati.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1

# Bazna slika već radi kao UID 101; ovdje je to napisano izričito.
USER 101

# ENTRYPOINT i CMD se nasljeđuju iz bazne slike (nginx u prvom planu).
