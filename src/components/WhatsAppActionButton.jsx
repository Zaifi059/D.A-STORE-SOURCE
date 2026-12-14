import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function WhatsAppActionButton() {
  const [contact, setContact] = useState(null);

  useEffect(() => {
    let active = true;
<<<<<<< HEAD
    if (typeof supabase.rpc !== 'function') return () => { active = false; };
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
    supabase.rpc('get_store_whatsapp_contact').then(({ data, error }) => {
      if (!active || error) return;
      const row = Array.isArray(data) ? data[0] : data;
      setContact(row ?? null);
<<<<<<< HEAD
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const phone = String(contact?.phone || '+92 309 6900447').replace(/\D/g, '');
=======
    });
    return () => { active = false; };
  }, []);

  const phone = String(contact?.phone ?? '').replace(/\D/g, '');
  if (!phone) return null;
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a

  const message = String(contact?.message || 'Hello, I need help from D.A STORE.').trim();
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with D.A STORE on WhatsApp"
<<<<<<< HEAD
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-4 py-3 font-semibold text-[#111] shadow-xl shadow-black/40 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3D77A]"
=======
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 font-semibold text-[#07110A] shadow-xl shadow-black/30 transition hover:bg-[#35E574] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
    >
      <MessageCircle size={19} /> <span>WhatsApp us</span>
    </a>
  );
}
