import json,time,uuid,urllib.request as u,urllib.parse as q
b="http://127.0.0.1:8188"
def get(p): return json.load(u.urlopen(b+p,timeout=20))
qq=get("/queue"); print("queue running/pending:",len(qq["queue_running"]),len(qq["queue_pending"]))
if qq["queue_running"] or qq["queue_pending"]: raise SystemExit("ComfyUI is busy; not adding a job")
bd=uuid.uuid4().hex; img=open("test_image.png","rb").read()
body=(f'--{bd}\r\nContent-Disposition: form-data; name="image"; filename="setup_test_cabin.png"\r\nContent-Type: image/png\r\n\r\n').encode()+img+f'\r\n--{bd}--\r\n'.encode()
name=json.load(u.urlopen(u.Request(b+"/upload/image",body,{"Content-Type":"multipart/form-data; boundary="+bd}),timeout=30))["name"]
N=lambda c,**i:{"class_type":c,"inputs":i}
g={"70":N("UNETLoader",unet_name="flux-2-klein-4b-fp8.safetensors",weight_dtype="default"),
"71":N("CLIPLoader",clip_name="qwen_3_4b.safetensors",type="flux2",device="default"),"72":N("VAELoader",vae_name="flux2-vae.safetensors"),
"76":N("LoadImage",image=name),"80":N("ImageScaleToTotalPixels",image=["76",0],upscale_method="nearest-exact",megapixels=1,resolution_steps=1),
"99":N("GetImageSize",image=["80",0]),"66":N("EmptyFlux2LatentImage",width=["99",0],height=["99",1],batch_size=1),
"62":N("Flux2Scheduler",steps=4,width=["99",0],height=["99",1]),"61":N("KSamplerSelect",sampler_name="euler"),"73":N("RandomNoise",noise_seed=42),
"74":N("CLIPTextEncode",clip=["71",0],text="Change the scene to a snowy winter night with a starry sky and warm light glowing in the cabin windows. Keep the cabin and lake in the same place."),
"82":N("ConditioningZeroOut",conditioning=["74",0]),"122":N("VAEEncode",pixels=["80",0],vae=["72",0]),
"123":N("ReferenceLatent",conditioning=["74",0],latent=["122",0]),"121":N("ReferenceLatent",conditioning=["82",0],latent=["122",0]),
"63":N("CFGGuider",model=["70",0],positive=["123",0],negative=["121",0],cfg=1),
"64":N("SamplerCustomAdvanced",noise=["73",0],guider=["63",0],sampler=["61",0],sigmas=["62",0],latent_image=["66",0]),
"65":N("VAEDecode",samples=["64",0],vae=["72",0]),"9":N("SaveImage",images=["65",0],filename_prefix="setup_test_edit")}
t=time.time()
try: pid=json.load(u.urlopen(u.Request(b+"/prompt",json.dumps({"prompt":g}).encode(),{"Content-Type":"application/json"}),timeout=30))["prompt_id"]
except u.HTTPError as e: raise SystemExit(e.read().decode()[:2500])
while time.time()-t<240:
    h=get("/history/"+pid).get(pid)
    if h:
        s=h["status"]; print(s["status_str"],round(time.time()-t,1),"s")
        for o in h["outputs"].values():
            for i in o.get("images",[]): open("test_edit.png","wb").write(u.urlopen(b+"/view?"+q.urlencode({k:i[k] for k in("filename","subfolder","type")}),timeout=30).read()); print(i["filename"])
        if s["status_str"]!="success": print(json.dumps(s)[:2500])
        break
    time.sleep(1)
else: print("not finished after 240 s",pid)
