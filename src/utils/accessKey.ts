export function requestAccessKey(service: 'staff' | 'email') {
  const dialog = document.createElement('dialog');
  dialog.className = 'card-surface p-5 w-96 max-w-[92vw]';
  dialog.innerHTML = `<form method="dialog" class="space-y-4">
    <label class="block font-semibold"><span></span>
      <input class="input-field mt-2" type="password" autocomplete="off" required autofocus>
    </label>
    <p class="text-sm">Sign out to clear the key from this session.</p>
    <div class="flex justify-end gap-2"><button type="button" class="btn-secondary">Cancel</button>
    <button value="ok" class="btn-primary">Continue</button></div></form>`;
  dialog.querySelector('span')!.textContent = service === 'staff' ? 'Staff access key' : 'Email relay access key';
  document.body.append(dialog);
  dialog.querySelector('button')!.onclick = () => dialog.close();
  return new Promise<string>((resolve) => {
    dialog.onclose = () => {
      resolve(dialog.returnValue === 'ok' ? dialog.querySelector('input')!.value.trim() : '');
      dialog.remove();
    };
    dialog.showModal();
  });
}
