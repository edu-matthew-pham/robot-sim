# Radio receive probe

## Probe @showdialog

For the security page's checks (replay and tamper). Both boards send a new
text ("m1", "m2", …) and number every 1.5 seconds, and report everything they
receive on the "probe" sim channel: serial number, receive count, what arrived.

```template
radio.setGroup(7)
radio.setTransmitSerialNumber(true)
let sent = 0
let got = 0
function report (text: string) {
    control.simmessages.send("probe", Buffer.fromUTF8("" + control.deviceSerialNumber() + " " + got + " " + text), false)
}
radio.onReceivedString(function (receivedString) {
    got += 1
    report("text " + receivedString)
})
radio.onReceivedNumber(function (receivedNumber) {
    got += 1
    report("number " + receivedNumber)
})
basic.forever(function () {
    sent += 1
    radio.sendString("m" + sent)
    radio.sendNumber(sent)
    basic.pause(1500)
})
```
