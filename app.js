import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Paste your Supabase project values here after creating the project.
const SUPABASE_URL = "https://wzhmaeoarphnsydzupvb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_XQw5pHdBaqhNfhooYbFElw_bjZB1GqR";

const $ = (id) => document.getElementById(id);
const gate = $("gate"), chat = $("chat"), form = $("room-form");
let mode = "create", supabase, roomId, userId, nickname, channel;

const configured = !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
if (configured) supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === button));
    $("enter-button").innerHTML = mode === "create" ? 'Create our room <span>↗</span>' : 'Join our room <span>↗</span>';
    $("code-hint").textContent = mode === "create"
      ? "Create a new private room. Share the exact same code with the other person."
      : "Enter the exact code used by the person who created the room.";
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!configured) return setGateStatus("Add your Supabase URL and anon key in app.js first.");
  nickname = $("nickname").value.trim();
  const code = $("room-code").value.trim();
  if (!nickname || code.length < 10) return setGateStatus("Enter a name and a room code of at least 10 characters.");
  setGateStatus("Opening your private room…");
  $("enter-button").disabled = true;
  try {
    const { data: authData, error: authError } = await supabase.auth.signInAnonymously();
    if (authError) throw authError;
    userId = authData.user.id;
    const rpc = mode === "create" ? "create_private_room" : "join_private_room";
    const { data, error } = await supabase.rpc(rpc, { p_code: code });
    if (error) throw error;
    roomId = data;
    $("my-name").textContent = nickname;
    gate.classList.add("hidden"); chat.classList.remove("hidden");
    $("connection-status").textContent = "Connected to your room";
    await loadMessages();
    subscribeToMessages();
    $("message-input").focus();
  } catch (error) {
    setGateStatus(error.message || "Could not open the room. Check the code and try again.");
  } finally {
    $("enter-button").disabled = false;
  }
});

async function loadMessages() {
  const { data, error } = await supabase.from("messages")
    .select("id, user_id, nickname, body, created_at")
    .eq("room_id", roomId).order("created_at", { ascending: true }).limit(250);
  if (error) throw error;
  $("messages").innerHTML = "";
  if (!data.length) showEmpty();
  data.forEach(renderMessage);
  scrollToBottom();
}

function subscribeToMessages() {
  channel = supabase.channel(`room-${roomId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
      payload => {
        $("empty-state")?.remove();
        renderMessage(payload.new);
        scrollToBottom();
      })
    .subscribe(status => {
      $("connection-status").textContent = status === "SUBSCRIBED" ? "Live connection" : "Reconnecting…";
    });
}

$("message-form").addEventListener("submit", async event => {
  event.preventDefault();
  const input = $("message-input"), body = input.value.trim();
  if (!body || !roomId) return;
  input.disabled = true;
  try {
    const { error } = await supabase.from("messages").insert({
      room_id: roomId, user_id: userId, nickname, body
    });
    if (error) throw error;
    input.value = "";
    setChatStatus("");
  } catch (error) {
    setChatStatus(error.message || "Message could not be sent.");
  } finally { input.disabled = false; input.focus(); }
});

function renderMessage(message) {
  if (document.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`)) return;
  $("empty-state")?.remove();
  const wrap = document.createElement("article");
  wrap.className = `message${message.user_id === userId ? " mine" : ""}`;
  wrap.dataset.messageId = message.id;
  const meta = document.createElement("div"); meta.className = "message-meta";
  meta.textContent = message.user_id === userId ? "You" : message.nickname;
  const bubble = document.createElement("div"); bubble.className = "bubble"; bubble.textContent = message.body;
  const time = document.createElement("div"); time.className = "message-time";
  time.textContent = new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(meta, bubble, time); $("messages").append(wrap);
}
function showEmpty() {
  $("messages").innerHTML = '<div class="empty-state" id="empty-state"><div class="empty-heart">♡</div><h3>Your story starts here.</h3><p>Send the first message.</p></div>';
}
function scrollToBottom() { $("messages").scrollTop = $("messages").scrollHeight; }
function setGateStatus(text) { $("gate-status").textContent = text; }
function setChatStatus(text) { $("chat-status").textContent = text; }

$("leave-button").addEventListener("click", async () => {
  if (channel) await supabase.removeChannel(channel);
  await supabase.auth.signOut();
  roomId = userId = null; chat.classList.add("hidden"); gate.classList.remove("hidden");
  $("messages").innerHTML = ""; setGateStatus("");
});
