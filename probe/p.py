import base64, requests
r = requests.get("https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/emblem/regular/2026/emblemF_SM.png", timeout=20)
print("B64", base64.b64encode(r.content).decode())
