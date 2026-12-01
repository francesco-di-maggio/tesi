{
    "patcher": {
        "fileversion": 1,
        "appversion": {
            "major": 9,
            "minor": 2,
            "revision": 1,
            "architecture": "x64",
            "modernui": 1
        },
        "classnamespace": "box",
        "rect": [ 176.0, 117.0, 1000.0, 760.0 ],
        "boxes": [
            {
                "box": {
                    "id": "title",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 40.0, 20.0, 400.0, 20.0 ],
                    "text": "TESI V3 - OSC control examples"
                }
            },
            {
                "box": {
                    "id": "help",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 40.0, 50.0, 850.0, 20.0 ],
                    "text": "1. Unlock (Cmd-E), replace each NODE-MAC below with a MAC from the monitor, then lock (Cmd-E)."
                }
            },
            {
                "box": {
                    "id": "help2",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 40.0, 75.0, 850.0, 20.0 ],
                    "text": "2. Click a MAC to select it. Then click a command below. Results appear in the Max Console."
                }
            },
            {
                "box": {
                    "id": "board5label",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 40.0, 110.0, 95.0, 20.0 ],
                    "text": "Board 5 MAC:"
                }
            },
            {
                "box": {
                    "id": "board5",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 140.0, 110.0, 112.0, 22.0 ],
                    "text": "A0:F2:62:E3:4A:9C"
                }
            },
            {
                "box": {
                    "id": "board6label",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 330.0, 110.0, 95.0, 20.0 ],
                    "text": "Board 6 MAC:"
                }
            },
            {
                "box": {
                    "id": "board6",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 430.0, 110.0, 109.0, 22.0 ],
                    "text": "A0:F2:62:E3:57:34"
                }
            },
            {
                "box": {
                    "id": "targetlabel",
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 620.0, 110.0, 70.0, 20.0 ],
                    "text": "Selected:"
                }
            },
            {
                "box": {
                    "id": "target",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 690.0, 110.0, 165.0, 22.0 ],
                    "text": "A0:F2:62:E3:4A:9C"
                }
            },
            {
                "box": {
                    "id": "setargs",
                    "maxclass": "newobj",
                    "numinlets": 1,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 145.0, 110.0, 22.0 ],
                    "text": "prepend setargs"
                }
            },
            {
                "box": {
                    "id": "display",
                    "maxclass": "newobj",
                    "numinlets": 1,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 170.0, 145.0, 90.0, 22.0 ],
                    "text": "prepend set"
                }
            },
            {
                "box": {
                    "id": "mode",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 195.0, 300.0, 22.0 ],
                    "text": "/tesi/v3/mode/set $1 42103 1 1"
                }
            },
            {
                "box": {
                    "id": "mute",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 225.0, 300.0, 22.0 ],
                    "text": "/tesi/v3/mute/set $1 42103 2 0"
                }
            },
            {
                "box": {
                    "id": "led",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 255.0, 350.0, 22.0 ],
                    "text": "/tesi/v3/led/set $1 42103 3 -1 255 0 0 8"
                }
            },
            {
                "box": {
                    "id": "follow",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 285.0, 300.0, 22.0 ],
                    "text": "/tesi/v3/led/follow $1 42103 4"
                }
            },
            {
                "box": {
                    "id": "pitch",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 315.0, 330.0, 22.0 ],
                    "text": "/tesi/v3/sound/pitch $1 42103 5 440."
                }
            },
            {
                "box": {
                    "id": "timbre",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 345.0, 330.0, 22.0 ],
                    "text": "/tesi/v3/sound/timbre $1 42103 6 0.5"
                }
            },
            {
                "box": {
                    "id": "level",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 375.0, 330.0, 22.0 ],
                    "text": "/tesi/v3/sound/level $1 42103 7 0.2"
                }
            },
            {
                "box": {
                    "id": "trigger",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 405.0, 320.0, 22.0 ],
                    "text": "/tesi/v3/sound/trigger $1 42103 8"
                }
            },
            {
                "box": {
                    "id": "get",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 435.0, 300.0, 22.0 ],
                    "text": "/tesi/v3/sound/get $1 42103 9"
                }
            },
            {
                "box": {
                    "id": "subscribe",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 465.0, 350.0, 22.0 ],
                    "text": "/tesi/v3/events/subscribe $1 42103 10 1"
                }
            },
            {
                "box": {
                    "id": "unsubscribe",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 495.0, 350.0, 22.0 ],
                    "text": "/tesi/v3/events/subscribe $1 42103 11 0"
                }
            },
            {
                "box": {
                    "id": "ping",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 40.0, 525.0, 190.0, 22.0 ],
                    "text": "/tesi/v3/ping 42103 123"
                }
            },
            {
                "box": {
                    "id": "send",
                    "maxclass": "newobj",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 40.0, 575.0, 220.0, 22.0 ],
                    "text": "udpsend 192.168.8.255 42101"
                }
            },
            {
                "box": {
                    "id": "host",
                    "maxclass": "message",
                    "numinlets": 2,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 290.0, 575.0, 160.0, 22.0 ],
                    "text": "host 192.168.8.255"
                }
            },
            {
                "box": {
                    "id": "recv",
                    "maxclass": "newobj",
                    "numinlets": 1,
                    "numoutlets": 1,
                    "outlettype": [ "" ],
                    "patching_rect": [ 540.0, 195.0, 130.0, 22.0 ],
                    "saved_object_attributes": {
                        "port": 42103
                    },
                    "text": "udpreceive 42103"
                }
            },
            {
                "box": {
                    "id": "print",
                    "maxclass": "newobj",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 540.0, 225.0, 150.0, 22.0 ],
                    "text": "print TESI-CONTROL"
                }
            },
            {
                "box": {
                    "id": "note1",
                    "linecount": 2,
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 480.0, 280.0, 346.0, 33.0 ],
                    "text": "LED: click led/set for red; led/follow restores the mode indicator."
                }
            },
            {
                "box": {
                    "id": "note2",
                    "linecount": 2,
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 480.0, 335.0, 360.0, 33.0 ],
                    "text": "Sound: click mute/set, level, timbre, then trigger. Start quiet; keep speakers away from ears."
                }
            },
            {
                "box": {
                    "id": "note3",
                    "linecount": 2,
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 480.0, 390.0, 360.0, 33.0 ],
                    "text": "Buttons: click subscribe, then press the board's buttons. Subscribe again after 30 seconds."
                }
            },
            {
                "box": {
                    "id": "note4",
                    "linecount": 2,
                    "maxclass": "comment",
                    "numinlets": 1,
                    "numoutlets": 0,
                    "patching_rect": [ 480.0, 445.0, 360.0, 33.0 ],
                    "text": "Ack result: 0 accepted, 1 invalid, 2 unavailable. Ping replies from all nodes."
                }
            }
        ],
        "lines": [
            {
                "patchline": {
                    "destination": [ "display", 0 ],
                    "order": 0,
                    "source": [ "board5", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "setargs", 0 ],
                    "order": 1,
                    "source": [ "board5", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "display", 0 ],
                    "order": 0,
                    "source": [ "board6", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "setargs", 0 ],
                    "order": 1,
                    "source": [ "board6", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "target", 0 ],
                    "source": [ "display", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "follow", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "get", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "host", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "led", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "level", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "mode", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "mute", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "ping", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "pitch", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "print", 0 ],
                    "source": [ "recv", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "follow", 0 ],
                    "order": 7,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "get", 0 ],
                    "order": 2,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "led", 0 ],
                    "order": 8,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "level", 0 ],
                    "order": 4,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "mode", 0 ],
                    "order": 10,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "mute", 0 ],
                    "order": 9,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "pitch", 0 ],
                    "order": 6,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "subscribe", 0 ],
                    "order": 1,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "timbre", 0 ],
                    "order": 5,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "trigger", 0 ],
                    "order": 3,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "unsubscribe", 0 ],
                    "order": 0,
                    "source": [ "setargs", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "subscribe", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "timbre", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "trigger", 0 ]
                }
            },
            {
                "patchline": {
                    "destination": [ "send", 0 ],
                    "source": [ "unsubscribe", 0 ]
                }
            }
        ],
        "autosave": 0
    }
}