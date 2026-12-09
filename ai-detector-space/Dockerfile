# Hugging Face Space (Docker) that serves SlopTotal's JSON API for ArticuWrite.
# Needs a machine with about 12 GB of RAM: the free "CPU basic" Space has 16 GB.
FROM ghcr.io/pablocaeg/sloptotal

# Let the ArticuWrite pages (GitHub Pages) call this server from the browser.
ENV SLOPTOTAL_FIRST_PARTY_ORIGINS="^https://l2practice\.github\.io$|^http://localhost(:[0-9]+)?$"

# The README front matter sets app_port: 8000, the port SlopTotal listens on.
