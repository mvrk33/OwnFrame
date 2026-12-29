# Security

OwnFrame is made for a home network that you trust.

- **Do not put it on the internet.** It uses plain HTTP. Never forward its port on your router.
- One password is shared by everyone who uses it. Each browser gets its own private ID, and people cannot see each other's things.
- ComfyUI and the voice service listen only on the computer itself.
- `.env` can hold a Hugging Face token. Git ignores that file. If a token ever leaks, delete it at https://huggingface.co/settings/tokens.
- Finished videos stay in ComfyUI's `output/pip-studio` folder, so anyone who uses the computer itself can open them.

## Reporting a problem
Use **Security > Report a vulnerability** on GitHub if it is available, or contact the owner of the repository privately. Please do not open a public issue for it.
