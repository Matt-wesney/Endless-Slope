import numpy as np, soundfile as sf, lameenc, pathlib
banks={"mountain":[9,["summit-loop","pines-loop","blizzard-loop","flakes-loop","stove-loop","cable-loop"]],"motion":[7,["runners-loop","basecoat-loop","flutter-loop","soar-loop","chatter-loop","spectators-loop"]],"lodge":[2,["step-1","step-2","step-3","step-4","cat-1","cat-2","cocoa-1","fire-1","enter-1","exit-1","ski-1","board-1","unfold-1","fold-1","focus-1","bell-1"]],"edges":[1.6,["slice-1","slice-2","slice-3","frost-1","frost-2","spray-1","spray-2","tips-1","skiland-1","flex-1","tail-1","strain-1","cloth-1","cloth-2","weight-1","impact-1"]],"park":[1.8,["knock-1","slide-1","slip-1","branch-1","branch-2","stone-1","post-1","dive-1","shake-1","pole-1","gate-1","cowbell-1","bells-1","raven-1","songbird-1","glacier-1"]]}
pathlib.Path("output").mkdir()
for bank,(seconds,names) in banks.items():
    data,rate=sf.read(bank+'.wav',always_2d=True)
    loop=seconds>5
    for i,name in enumerate(names):
        if name not in ["summit-loop","pines-loop","blizzard-loop","flakes-loop","stove-loop","cable-loop","runners-loop","basecoat-loop","flutter-loop","soar-loop","chatter-loop","spectators-loop","step-1","step-2","step-3","step-4","cat-1","cocoa-1","fire-1","enter-1","exit-1","ski-1","board-1","unfold-1","fold-1","focus-1","bell-1","slice-1","slice-2","slice-3","frost-1","frost-2","spray-1","tips-1","flex-1","strain-1","cloth-1","cloth-2","weight-1","knock-1","slide-1","slip-1","branch-1","branch-2","stone-1","post-1","dive-1","shake-1","pole-1","gate-1","cowbell-1","raven-1","songbird-1","glacier-1"]:continue
        a=data[round(i*seconds*rate):round((i+1)*seconds*rate)].copy()
        key=name.split('-')[0]
        if pathlib.Path(key+'.wav').exists():
            a,rate=sf.read(key+'.wav',always_2d=True)
        print(name,round(float(abs(a).max()),5))
        if loop:
            a=a[int(rate*.38):-int(rate*.38)]
        else:
            a=a.mean(axis=1,keepdims=True)
            loud=np.flatnonzero(abs(a[:,0])>abs(a).max()*.08)
            if len(loud):
                a=a[max(0,loud[0]-int(.012*rate)):max(loud[-1]+int(.14*rate),loud[0]+int(.35*rate))]
        n=min(len(a)//3,int(rate*(.045 if loop else .002)))
        a[:n]*=np.linspace(0,1,n)[:,None]
        n=min(len(a)//3,int(rate*.075))
        a[-n:]*=np.linspace(1,0,n)[:,None]
        a*=min(.82/max(.00001,abs(a).max()),(.115 if loop else .145)/max(.00001,np.sqrt(np.mean(a*a))))
        enc=lameenc.Encoder()
        enc.set_channels(a.shape[1])
        enc.set_bit_rate(160 if loop else 112)
        enc.set_in_sample_rate(rate)
        enc.set_quality(2)
        if len(a)<rate*.32:a=np.pad(a,((0,int(rate*.32)-len(a)),(0,0)))
        out=enc.encode((a*32767).astype('<i2').tobytes())+enc.flush()
        pathlib.Path('output',name.replace('basecoat','boardrumble')+'.mp3').write_bytes(out)

