# Dance robot: first moves

## Introduction @showdialog

Your robot is going to dance! Watch it on the stage as you build its moves.

## Start the robot

Drag ``||robot:robot kitronik move motor start||`` into ``||basic:on start||``.
Then add ``||robot:robot set color||`` and pick a colour for your dancer.

```blocks
robot.kitronikMoveMotor.start()
robot.setColor(0xff00ff)
```

## Step forward

From ``||robot:Robot||``, drag ``||robot:robot motor tank||`` into ``||basic:forever||``.
Set both wheels to ``60`` and the time to ``1000`` ms. Watch your robot move forward on the stage.

```blocks
robot.kitronikMoveMotor.start()
robot.setColor(0xff00ff)
basic.forever(function () {
    robot.motorTank(60, 60, 1000)
})
```

## Raise the arms

Add two ``||robot:robot arm angle||`` blocks. Set arm ``0`` to ``30`` and arm ``1`` to ``150``.
The angles are mirrored because the two servos face opposite ways.

```blocks
robot.kitronikMoveMotor.start()
robot.setColor(0xff00ff)
basic.forever(function () {
    robot.motorTank(60, 60, 1000)
    robot.armAngle(0, 30)
    robot.armAngle(1, 150)
})
```

## Spin and come back

Add a spin (wheels ``60`` and ``-60``), swap the arm angles, then reverse back to where you started.

```blocks
robot.kitronikMoveMotor.start()
robot.setColor(0xff00ff)
basic.forever(function () {
    robot.motorTank(60, 60, 1000)
    robot.armAngle(0, 30)
    robot.armAngle(1, 150)
    robot.motorTank(60, -60, 700)
    robot.armAngle(0, 150)
    robot.armAngle(1, 30)
    robot.motorTank(-60, -60, 1000)
    robot.motorStop()
    basic.pause(500)
})
```

```package
microbit-robot=github:edu-matthew-pham/microbit-robot#v2.9.1
```
