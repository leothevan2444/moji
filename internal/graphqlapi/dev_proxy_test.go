package graphqlapi

import (
	"context"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/access"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/graphqlapi/generated"
)

// Exercise the actual Vite config and Moji guard. This catches the string
// proxy shorthand changing Host only for /api while /graphql still works.
func TestDevelopmentProxyAccountAndWebSocketAuthentication(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node is needed for the Vite proxy integration")
	}
	web, err := filepath.Abs("../../web")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(web, "node_modules/vite/package.json")); err != nil {
		t.Skip("web dependencies are needed for the Vite proxy integration")
	}
	path := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(path, []byte("config_version: 4\n"), 0600); err != nil {
		t.Fatal(err)
	}
	store, err := config.OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	guard := access.New(func() config.AccessConfig { return store.Config().System.Access }, store)
	if _, err := guard.UpdateAccount("owner", "dev-proxy-password"); err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, nil, nil, "test")
	resolver.Access = guard
	backend := httptest.NewServer(guard.Middleware(NewGraphQLServer(generated.NewExecutableSchema(generated.Config{Resolvers: resolver}), guard)))
	defer backend.Close()
	script := `
 import assert from 'node:assert/strict';
 import net from 'node:net';
 import {createRequire} from 'node:module';
 import {pathToFileURL} from 'node:url';
 const backend=process.argv[1],web=process.argv[2];
 process.env.VITE_MOJI_API_TARGET=backend;process.env.MOJI_BUILD_VERSION='dev-proxy-test';
 const require=createRequire(web+'/package.json');
 const {createServer}=await import(pathToFileURL(require.resolve('vite')).href);
 const {default:WebSocket}=await import(pathToFileURL(require.resolve('ws')).href);
 async function start(legacy=false){
  const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const vite=await createServer({root:web,configFile:web+'/vite.config.ts',logLevel:'silent',cacheDir:process.argv[3]+(legacy?'/legacy':'/current'),server:{host:'127.0.0.1',port,strictPort:true,...(legacy?{proxy:{'/api':backend}}:{})}});
  await vite.listen();return {vite,origin:'http://127.0.0.1:'+vite.httpServer.address().port};
 }
 const login=(origin)=>fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'owner',password:'dev-proxy-password'})});
 const bad=await start(true);
 try{const response=await login(bad.origin);assert.equal(response.status,403);assert.equal((await response.json()).error,'ORIGIN_NOT_ALLOWED');}finally{await bad.vite.close();}
 const {vite,origin}=await start();
 try{
  const response=await login(origin);assert.equal(response.status,200);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const call=(path,body)=>fetch(origin+path,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const denied=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:'https://untrusted.invalid','Content-Type':'application/json'},body:JSON.stringify({username:'owner',password:'dev-proxy-password'})});assert.equal(denied.status,403);
  let result=await call('/graphql',{query:'{health{ok}}'});assert.equal(result.status,200);assert.equal((await result.json()).data.health.ok,true);
  await new Promise((resolve,reject)=>{
   const ws=new WebSocket(origin.replace('http:','ws:')+'/graphql','graphql-transport-ws',{headers:{Origin:origin,Cookie:cookie}});
   const timer=setTimeout(()=>{ws.terminate();reject(new Error('WebSocket timed out'));},5000);
   ws.on('error',error=>{clearTimeout(timer);reject(error);});
   ws.on('open',()=>ws.send(JSON.stringify({type:'connection_init'})));
   ws.on('message',raw=>{const message=JSON.parse(String(raw));if(message.type==='connection_ack')ws.send(JSON.stringify({id:'health',type:'subscribe',payload:{query:'{health{ok}}'}}));if(message.type==='next'){try{assert.equal(message.payload.data.health.ok,true);clearTimeout(timer);ws.close();resolve();}catch(error){clearTimeout(timer);ws.terminate();reject(error);}}});
  });
  result=await call('/api/auth/logout',{});assert.equal(result.status,200);
  result=await call('/graphql',{query:'{health{ok}}'});assert.equal(result.status,401);
  console.log('Legacy proxy: 403; configured proxy: login, GraphQL, WebSocket and logout verified');
 }finally{await vite.close();}
 `
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	command := exec.CommandContext(ctx, node, "--input-type=module", "-e", script, backend.URL, web, t.TempDir())
	command.Env = append(os.Environ(), "MOJI_BUILD_VERSION=dev-proxy-test", "NO_PROXY=127.0.0.1,localhost")
	output, err := command.CombinedOutput()
	if err != nil {
		t.Fatalf("Vite authentication integration: %v\n%s", err, output)
	}
	t.Log(string(output))
}
