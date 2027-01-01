# Microsoft Store review

## Justification for runFullTrust

Noname Soccer is a packaged Win32 desktop game. The executable starts the bundled Electron runtime and renders the local game using WebGL 2. It handles the native window, game controllers, per-user settings and user-initiated file exports. It runs as the signed-in user. It does not request administrator privileges, install services, start a local server or download application updates. The renderer is sandboxed with Node integration disabled.

## Notes for certification

No sign-in, purchase, subscription or special test account is required. The default menu language follows the system locale, with English as the fallback. Use TR or EN on the main menu. F2 shows controls. F3 opens settings and shows the version.

1. Start the game from the Windows Start menu. An internet connection is optional for single-player and local matches. Choose Quick Match and press Enter. Use the arrow keys to move, S to pass, D to shoot, E to sprint and Esc to pause. F11 or Alt+Enter switches full screen. Use Quit Game in the main menu to exit.
2. A standard gamepad is optional. In the default layout X passes, B shoots, A crosses and Y plays a through ball. Two players on the same computer can use a keyboard and a gamepad.
3. To test online play, use two devices. One may use https://nonamesoccer.com/play/ with compatible match rules. On each, choose Online and select Internet. Host a room on one device and enter its single-use code on the other. Both players confirm the match. There is no public matchmaking or chat.
4. For optional media export, turn on goal recording with F7 during a local match. Score, wait for the clip to finish and use the pause menu to save the goal as WebM. F8 saves a moment locally. Its JSON file can be exported from the saved moments list. These files stay on the device unless the player shares them.

## Listing links

- https://nonamesoccer.com/
- https://nonamesoccer.com/en/privacy/
- https://nonamesoccer.com/tr/privacy/
- https://github.com/hikalkan/noname-soccer/issues
