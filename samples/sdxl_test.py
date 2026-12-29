import json,sys,time,urllib.request as u,urllib.parse as q
b=f"http://127.0.0.1:{sys.argv[1]}"; ck="sd_xl_base_1.0_0.9vae.safetensors"
def get(p): return json.load(u.urlopen(b+p,timeout=20))
names=get("/object_info/CheckpointLoaderSimple")["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"]
print("SDXL visible to ComfyUI:", ck in json.dumps(names))
def N(c,**i): return {"class_type":c,"inputs":i}
g={"1":N("CheckpointLoaderSimple",ckpt_name=ck),
"2":N("CLIPTextEncode",clip=["1",1],text="a cozy wooden cabin beside a mountain lake at sunrise, mist, pine trees, detailed landscape photograph"),
"3":N("CLIPTextEncode",clip=["1",1],text="blurry, low quality, watermark, text"),
"4":N("EmptyLatentImage",width=1024,height=1024,batch_size=1),
"5":N("KSampler",model=["1",0],positive=["2",0],negative=["3",0],latent_image=["4",0],seed=42,steps=25,cfg=6.5,sampler_name="dpmpp_2m",scheduler="karras",denoise=1.0),
"6":N("VAEDecode",samples=["5",0],vae=["1",2]),"7":N("SaveImage",images=["6",0],filename_prefix="setup_test")}
r=u.Request(b+"/prompt",json.dumps({"prompt":g}).encode(),{"Content-Type":"application/json"})
t=time.time(); pid=json.load(u.urlopen(r,timeout=30))["prompt_id"]
while time.time()-t<240:
    h=get("/history/"+pid).get(pid)
    if h:
        print("status:",h["status"]["status_str"],"seconds:",round(time.time()-t,1))
        for o in h["outputs"].values():
            for i in o.get("images",[]):
                open("test_image.png","wb").write(u.urlopen(b+"/view?"+q.urlencode(i),timeout=30).read()); print("saved",i)
        if h["status"]["status_str"]!="success": print(json.dumps(h["status"])[:2500])
        break
    time.sleep(1)
else: print("not finished after 240 s; prompt",pid)
