# Radio probe

## Probe @showdialog

Sends every kind of radio packet once a second, for checking the packet format.

```template
radio.setGroup(7)
radio.setTransmitSerialNumber(true)
basic.forever(function () {
    radio.sendNumber(42)
    radio.sendString("hello")
    radio.sendValue("temp", 21)
    radio.sendNumber(3.5)
    radio.sendValue("pi", 3.25)
    basic.pause(1000)
})
```
