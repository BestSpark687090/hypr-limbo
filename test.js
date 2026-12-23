const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const { createServer } = require("node:http");

const execFileAsync = promisify(execFile);
const random = (strings) => strings[Math.floor(Math.random() * strings.length)];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
async function runTask(command, args) {
    try {
        const { stdout } = await execFileAsync(command, args);
        // console.log("Node version:", stdout.trim());
        // expected json.parse cause of -j flag in hyprctl
        // nvm
        return stdout;
        // Code here runs only after the command finishes.
        // console.log("Command finished");
    } catch (error) {
        console.error("Command failed:", error.message);
        process.exitCode = 1;
    }
}
//
async function checkIfCanMove(){
    tolerance = 5
    const task = await runTask("hyprctl", ["clients", "-j"]);
    const clients = JSON.parse(task);

    // FocusHistoryID 0 is typically the currently focused window;
    // fall back to activewindow if needed.
    const current = clients.find((c) => c.focusHistoryID === 0);
    if (!current) return null;

    const peers = clients.filter(
        (c) =>
        c.address !== current.address &&
        !c.floating &&
        c.workspace?.id === current.workspace?.id
    );

    const [cx, cy] = current.at;
    const [cw, ch] = current.size;

    const overlapsY = (p) =>
    p.at[1] < cy + ch - tolerance && p.at[1] + p.size[1] > cy + tolerance;
    const overlapsX = (p) =>
    p.at[0] < cx + cw - tolerance && p.at[0] + p.size[0] > cx + tolerance;

    return {
        current: current.address,
        l: peers.some((p) => p.at[0] + p.size[0] <= cx + tolerance && overlapsY(p)),
        r: peers.some((p) => p.at[0] >= cx + cw - tolerance && overlapsY(p)),
        u: peers.some((p) => p.at[1] + p.size[1] <= cy + tolerance && overlapsX(p)),
        d: peers.some((p) => p.at[1] >= cy + ch - tolerance && overlapsX(p)),
    };

}
const move = async (d) => await runTask("hyprctl", ["dispatch", "swapwindow", d]);
async function moveWindow(){
    const h2 = await checkIfCanMove()
    // console.log(h2)
    let stupidArray = [];
    if(h2.l) stupidArray.push("l");
    if(h2.r) stupidArray.push("r");
    if(h2.u) stupidArray.push("u");
    if(h2.d) stupidArray.push("d")
    const dir = random(stupidArray);
    // console.log("picked",dir);
    const out = await runTask("hyprctl", ["dispatch", "swapwindow", dir]);
    // console.log(out);
}
let windowNum = 0;
async function spawnWindow(){
    let num = await getWindows();
    let h = await runTask("hyprctl", [
        "dispatch",
        "exec",
        `kitty sh -c 'sleep 3;kitten icat ${__dirname}/limbo2.png; read'`
    ]);
    windowNum++;
    await sleep(175);
    // console.log(h)
}
async function getWindows(){
    let clients = await runTask("hyprctl", ["clients", "-j"]);
    clients = JSON.parse(clients);
    // console.log(h2);
    let workspace = await runTask("hyprctl", ["activeworkspace", "-j"]);
    workspace = JSON.parse(workspace);
    const newClients = clients.filter(space => space.workspace.id == workspace.id);
    // console.log(clients)
    return newClients;
}
async function focusWindow(n){
    const windows = await getWindows()
    await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[n].address}`]);
}
async function h(){

    // console.log(newClients);
    // NOW we gotta MOVE the windows

    await runTask("hyprctl", ["dispatch", "workspace", "4"]);
    await sleep(500);
    // for (let i=0;i<;i++){
    await spawnWindow();
    await sleep(200);
    // let windows = await getWindows();
    // // console.log(windows);
    // await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[0].address}`]);
    await focusWindow(0);
    await spawnWindow();
    await spawnWindow();
    await spawnWindow();// split bottom right in half, then we gotta move UP to get to the next.
    // | |__
    ///| |
    // focus on the window we just made... somehow
    await sleep(300);
    // windows = await getWindows();
    // await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[3].address}`]);
    await focusWindow(3);
    await move("u"); // move up, to split the next
    // await move("u"); // again?
    await spawnWindow();
    // await spawnWindow();
    await move("l");
    // await move("l");
    // actually wait just focus first window we made cause... yeah
    // no need for change cause we're better
    await sleep(200);
    // windows = await getWindows()
    // await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[0].address}`]);
    await focusWindow(0);
    await spawnWindow();
    // await move("r");
    // oh yay, trial and error!
    // windows = await getWindows();
    // await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[3].address}`]);
    // await focusWindow(3); // unneeded?
    // now split 0 and 4??
    // await focusWindow(0);
    // await focusWindow(3);
    await spawnWindow();
    await focusWindow(0);
    // await spawnWindow();
    // because this is the last one we need to CHECK when it does
    // oh wait... its the hyprctl... we cant get the output from there... gotta make it GIVE us something..
    // OH! how about a "webhook"
    const child = spawn("hyprctl", [
        "dispatch",
        "exec",
        `kitty sh -c 'sleep 3;kitten icat ${__dirname}/limbo2.png; sleep 0.01; curl localhost:7090/; read'`]);
    const serv = createServer(async function(req,res){
        // it'll go... hopefully automagically?
        console.log("READY!!");
        await sleep(100);
        let num = parseInt(process.argv[2])
        if(isNaN(num)) num = 32;
        for (let i=0;i<num;i++){
            const windows = await getWindows()
            await runTask("hyprctl", ["dispatch", "focuswindow", `address:${random(windows).address}`]);
            moveWindow();
            await sleep(50);
        }
        serv.close()
        await sleep(3000);
        for (let i=0;i<8;i++){
            await runTask("hyprctl", ["dispatch", "killactive"])
            await sleep(175);
        }
        return res.end();
    }).listen(7090);
    // let discard = false;
    // child.stdout.on('data', async function (data){
    //     if(!discard) {discard = true; console.log("discarding...",data); return;}
    //
    // })
    await sleep(10000);

    // await spawnWindow();
    // await runTask("hyprctl", ["dispatch", "focuswindow",`address:${windows[4].address}`]);
    // await spawnWindow();
    // await spawnWindow();
    // }
    // SWAPS:
    // L
    // console.log(num)
    // Open a new window with `hyprctl dispatch exec kitty`
    // `kitten icat ~/hypr/limbo2.png`
    // hyprctl dispatch exec "kitty sh -c 'kitten icat ~/hypr/limbo2.png; sleep 5'"
    // change 5 to whatever


}
h()
