# Radio test

## Radio test @showdialog

Press **A** on one micro:bit. The other one shows a heart and its robot glides.

## Test

```template
robot.kitronikMoveMotor.start()
radio.setGroup(1)
input.onButtonPressed(Button.A, function () {
    basic.showIcon(IconNames.Yes)
    radio.sendString("start")
})
radio.onReceivedString(function (receivedString) {
    basic.showIcon(IconNames.Heart)
    dance.glide(DanceGlide.Walk, 4)
})
```

```package
robot-dance=github:edu-matthew-pham/robot-dance#v0.4.1
```
