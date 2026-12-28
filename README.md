<p align="center">
  <img src="./assets/nibay-icon.webp" width="96" height="96" alt="Nibay" />
</p>

# Nibay

🏠 A tiny dark dashboard for Mihomo (Nikki) on your home router.

- ⚡ Built with Preact, Signals, and Canvas: `dist.zip` is about 40 KB
- 🧭 Works with any Mihomo config: proxies, providers, connections, rules, and live logs
- 🔑 Saves your router login in the browser

## ⚙️ Mihomo

```yaml
external-ui: ui
external-ui-url: https://github.com/vitoegg/Nibay/releases/latest/download/dist.zip
```

## 🚀 Release

Bump `version` in `package.json` → push tag `v<version>`. CI builds `dist.zip` and keeps only the latest release and run.

## 🙏 Thanks

[Zephyruso/zashboard](https://github.com/Zephyruso/zashboard) · [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo)
