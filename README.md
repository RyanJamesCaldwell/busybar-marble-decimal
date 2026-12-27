# Marble Decimal

A rolling-ball clock for BUSY Bar with minute, ten-minute and hour rails. The digital dial stays readable during the motion.

![Front display at 08:47](screenshots/catalog/front-1.png)

![Rear display at 08:47](screenshots/catalog/back-1.png)

## Read the time

At **08:47**, eight steel hour marbles rest on the bottom rail, four amber tens in the middle and seven teal ones on top. Ignore the shaded marble in the lift and the returning marbles along the base.

| Rail | Each ball | Resting count | Action |
| --- | --- | --- | --- |
| Top | 1 minute | 0–9 | The tenth tips the rail; one passes down. |
| Middle | 10 minutes | 0–5 | The sixth tips the rail; one passes down. |
| Bottom | 1 hour | 1–12 | The twelve drain before the new hour enters. |

The hour rail cycles every 12 hours even when the digital clock uses 24-hour time. The rear display labels the counts and shows the live time throughout demos.

## Controls

| Input | Result |
| --- | --- |
| Wheel up | Demonstrate the noon cascade. |
| Wheel down | Demonstrate the hour reset. |
| Turn again | Step one minute per detent in either direction. |
| Short Start | Return to live. |
| Short OK | Toggle the rear controls guide. |
| Hold OK | Switch 12- or 24-hour digit format for this session. |
| Short Back | Stop and release the displays. |

The demo returns to live 30 seconds after the last wheel input.

## Build and test

Use Node 24. From this directory:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The locked BUSY CLI builds `dist/dev.ryanjamescaldwell.decimal.tgz`. Tests include typechecking, the built SDK package through a closed fetch harness, controls and clock corrections, and exhaustive swept-pixel continuity checks.

Install using BUSY CLI or the device's web interface; see [BUSY Bar JS apps](https://docs.busy.app/bar/dev/js-apps). A device is not required to run the test suite. The screenshots are captured from the official BUSY Bar Emulator; the app requires firmware API 27.12.0. No claim of current physical firmware testing is made here.

## Runtime and privacy

The app uses only the on-device local time and display HTTP APIs. It runs offline, silently, without accounts, telemetry, network services or persistent personal data. The app does not transmit information off the device.

Created with OpenAI Codex and owner-directed design iteration. The original project code and artwork are [MIT licensed](LICENSE); see [third-party notices](THIRD_PARTY_NOTICES.md).
