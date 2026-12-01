{
  "patcher": {
    "fileversion": 1,
    "appversion": { "major": 8, "minor": 6, "revision": 0, "architecture": "x64", "modernui": 1 },
    "classnamespace": "box",
    "rect": [100.0, 100.0, 920.0, 620.0],
    "boxes": [
      { "box": { "id": "title", "maxclass": "comment", "text": "TESI V3 - OSC control examples", "patching_rect": [40.0, 20.0, 400.0, 22.0] } },
      { "box": { "id": "help", "maxclass": "comment", "text": "Edit NODE-MAC in a message to the target node's MAC from the monitor. Click to send.", "patching_rect": [40.0, 50.0, 700.0, 22.0] } },
      { "box": { "id": "help2", "maxclass": "comment", "text": "OSC results print in the Max Console. Change the host for another network. Port 42103 must be free.", "patching_rect": [40.0, 75.0, 740.0, 22.0] } },
      { "box": { "id": "mode", "maxclass": "message", "text": "/tesi/v3/mode/set NODE-MAC 42103 1 1", "patching_rect": [40.0, 125.0, 300.0, 22.0] } },
      { "box": { "id": "mute", "maxclass": "message", "text": "/tesi/v3/mute/set NODE-MAC 42103 2 0", "patching_rect": [40.0, 155.0, 300.0, 22.0] } },
      { "box": { "id": "led", "maxclass": "message", "text": "/tesi/v3/led/set NODE-MAC 42103 3 -1 255 0 0 8", "patching_rect": [40.0, 185.0, 350.0, 22.0] } },
      { "box": { "id": "follow", "maxclass": "message", "text": "/tesi/v3/led/follow NODE-MAC 42103 4", "patching_rect": [40.0, 215.0, 300.0, 22.0] } },
      { "box": { "id": "pitch", "maxclass": "message", "text": "/tesi/v3/sound/pitch NODE-MAC 42103 5 440.0", "patching_rect": [40.0, 245.0, 330.0, 22.0] } },
      { "box": { "id": "timbre", "maxclass": "message", "text": "/tesi/v3/sound/timbre NODE-MAC 42103 6 0.5", "patching_rect": [40.0, 275.0, 330.0, 22.0] } },
      { "box": { "id": "level", "maxclass": "message", "text": "/tesi/v3/sound/level NODE-MAC 42103 7 0.2", "patching_rect": [40.0, 305.0, 330.0, 22.0] } },
      { "box": { "id": "trigger", "maxclass": "message", "text": "/tesi/v3/sound/trigger NODE-MAC 42103 8", "patching_rect": [40.0, 335.0, 320.0, 22.0] } },
      { "box": { "id": "get", "maxclass": "message", "text": "/tesi/v3/sound/get NODE-MAC 42103 9", "patching_rect": [40.0, 365.0, 300.0, 22.0] } },
      { "box": { "id": "subscribe", "maxclass": "message", "text": "/tesi/v3/events/subscribe NODE-MAC 42103 10 1", "patching_rect": [40.0, 395.0, 350.0, 22.0] } },
      { "box": { "id": "unsubscribe", "maxclass": "message", "text": "/tesi/v3/events/subscribe NODE-MAC 42103 11 0", "patching_rect": [40.0, 425.0, 350.0, 22.0] } },
      { "box": { "id": "ping", "maxclass": "message", "text": "/tesi/v3/ping 42103 123", "patching_rect": [40.0, 455.0, 190.0, 22.0] } },
      { "box": { "id": "send", "maxclass": "newobj", "text": "udpsend 192.168.8.255 42101", "patching_rect": [40.0, 505.0, 220.0, 22.0] } },
      { "box": { "id": "host", "maxclass": "message", "text": "host 192.168.8.255", "patching_rect": [290.0, 505.0, 160.0, 22.0] } },
      { "box": { "id": "recv", "maxclass": "newobj", "text": "udpreceive 42103", "patching_rect": [540.0, 125.0, 130.0, 22.0] } },
      { "box": { "id": "print", "maxclass": "newobj", "text": "print TESI-CONTROL", "patching_rect": [540.0, 155.0, 150.0, 22.0] } },
      { "box": { "id": "note1", "maxclass": "comment", "text": "LED override: index -1 means all; brightness 0-32. Follow restores the mode indicator.", "patching_rect": [480.0, 210.0, 360.0, 40.0], "linecount": 2 } },
      { "box": { "id": "note2", "maxclass": "comment", "text": "Pitch 80-2000 Hz; timbre and level 0.0-1.0. Trigger respects mute.", "patching_rect": [480.0, 265.0, 360.0, 40.0], "linecount": 2 } },
      { "box": { "id": "note3", "maxclass": "comment", "text": "Subscriptions expire after 30 seconds; click subscribe again to renew.", "patching_rect": [480.0, 320.0, 350.0, 40.0], "linecount": 2 } }
    ],
    "lines": [
      { "patchline": { "source": ["mode", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["mute", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["led", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["follow", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["pitch", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["timbre", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["level", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["trigger", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["get", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["subscribe", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["unsubscribe", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["ping", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["host", 0], "destination": ["send", 0] } },
      { "patchline": { "source": ["recv", 0], "destination": ["print", 0] } }
    ]
  }
}
