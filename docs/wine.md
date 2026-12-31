# Wine and graphics

Why the image uses the Wine build and settings that it does. Tested on 2026-12-31 with Streamer.bot
1.0.7, on WSL2 and on a Linux machine with an Intel Arc GPU.

## Wine builds

The image uses **WineHQ staging 11.23**. Other builds were tried in its place:

| Build                                            | Result                                                   |
| ------------------------------------------------ | -------------------------------------------------------- |
| WineHQ staging 11.23                             | Works                                                    |
| Kron4ek staging and staging-tkg 11.23            | Work, with identical text and menus. No clear advantage. |
| Kron4ek Proton 11.0-3                            | Streamer.bot crashes within the first few clicks         |
| GE-Proton 11-20                                  | Same                                                     |
| Bottles soda 11.0-10, caffe 10.0, vaniglia 10.19 | Same                                                     |

The crash is a `MissingMethodException` for `ISelectionItemProvider.get_SelectionContainer` in the
Streamer.bot log, from Windows UI Automation. Only the first Proton build was also tested with a
clean .NET installation; the others reused one made by WineHQ staging.

To try another build, replace `/opt/wine-staging` in the `base` stage of the
[Dockerfile](../Dockerfile), then open a right-click menu, the C# editor and the chat window.

## Rendering

WPF, which draws the main window, is set to render on the CPU (`DisableHWAcceleration` in
[settings.reg](../rootfs/usr/local/share/streamerbot/settings.reg)). With hardware rendering, menus
and dropdowns are empty in every setup that was tried, and it does not save any CPU:

| Renderer                | Menus | CPU use with the C# editor open |
| ----------------------- | ----- | ------------------------------- |
| Software (used)         | Work  | 90%                             |
| OpenGL, Intel Arc       | Empty | 213%, the GPU is not used       |
| DXVK 3.2.1, Intel Arc   | Empty | 101%                            |
| OpenGL, WSL2 with a GPU | Empty | 130%, with wrong text colors    |

100% is one CPU core. The first three rows are from the Intel machine; software rendering took about
111% on WSL2. When idle, Streamer.bot uses about 2% with any renderer.

## ntsync

Do not pass `/dev/ntsync` to the container. With a Wine build that supports it (Kron4ek staging),
CPU use with the C# editor open went up from between 60% and 100% to 190%, because the editor
redraws constantly and `ntsync` lets it do that faster. Menus did not open any sooner. The WineHQ
package ignores the device.
