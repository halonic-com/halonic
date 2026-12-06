# The container the WSL image is built and checked in (HAL-6181).
# Debian, so mmdebstrap and the archive keyring are new enough for the current
# stable release (Ubuntu's are not). Pinned by digest: its archive keyring
# checks every package in the image (HAL-5845). Dependabot proposes new digests.
FROM debian:trixie@sha256:3cda3ca472ce45507a5109c6a3907093e24d9ae67d55954c9a07a45665dafba2
# libcap2-bin: getcap and setcap for check.sh.
RUN apt-get update \
 && apt-get install -y --no-install-recommends mmdebstrap debian-archive-keyring ca-certificates tar gzip libcap2-bin \
 && rm -rf /var/lib/apt/lists/*
