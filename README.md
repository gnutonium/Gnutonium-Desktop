<p align="center">
  <img src="docs/logo.png" alt="Gnutonium" width="360" />
</p>

# Gnutonium Desktop

Search for files on Gnutella, download them to your computer, and choose what you share with others.

[Download Gnutonium for Windows, Mac, or Linux](https://github.com/gnutonium/Gnutonium-Desktop/releases/latest)

![Gnutonium showing the search box, file type filters, and Connect button](docs/screenshot.png)

## Install Gnutonium

On the download page, look under **Assets** for your computer’s installer.

| Computer | What to do                                                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows  | Download the file ending in `-Setup.zip`. Choose **Extract All**, then open `Gnutonium-Setup.exe` from the extracted folder. Keep the files together. |
| Mac      | Open the `.dmg` file, drag **Gnutonium** to **Applications**, then open it from there.                                                                |
| Linux    | Extract the file ending in `-Setup.tar.gz` and run `installer` inside the extracted folder.                                                           |

Choose **x64** for Intel or AMD computers and **arm64** for Apple silicon or other ARM computers.

<details>
<summary>Can’t find an installer for your computer?</summary>

Choose the file for your system that ends in `-Gnutonium.zip`. Extract the whole ZIP and keep the files together.

- On Windows, open `Gnutonium.exe` inside **Gnutonium → bin**.
- On a Mac, drag `Gnutonium.app` to **Applications** and open it.
- On Linux, run `launcher` inside **Gnutonium → bin**.

</details>

## Choose your library

Gnutonium starts offline. Open **Library → Open folder** to see where your downloads will go.

**Gnutonium shares every file in this folder while you’re connected.** That includes finished downloads. Keep personal files in a separate folder.

You can keep the default folder. To pick another one, click **Disconnect** if you’re online, then follow these steps.

1. Open **Settings → Folders**.
2. Next to **Shared downloads**, click **Choose** and pick a folder.
3. Click **Save settings**, check the folder name, then click **Apply folders**.

Changing folders leaves your existing files where they are. To share a file you already have, put it in your shared folder and click **Rescan** in **Library**.

## Search for a file

1. Click **Connect** in the top right. Wait until you see **Connected**.
2. Open **Search**, type a few words such as `bird songs`, and press **Enter**. You can also paste a magnet link.
3. Choose a file type such as **Audio** to narrow the results. If nothing comes up, try **All files** or fewer words.

Your searches stay in the sidebar until you close them or disconnect.

## Download a file

Click the **download arrow** next to a result. Open **Downloads** to check progress, pause, or resume. When the download finishes, click **Open folder** to find it.

To save a file without sharing it, double-click the result and choose **Download as…**. Click **Folder**, pick a location outside your library, then click **Save here**.

## Stop sharing

Click **Disconnect** to stop sharing and pause transfers. Your download list stays saved.

Closing the window can leave Gnutonium running in the background. To exit completely, open the Gnutonium icon in the system tray or menu bar and choose **Quit Gnutonium**.

---

[Developer guide](DEVELOPER.md)
