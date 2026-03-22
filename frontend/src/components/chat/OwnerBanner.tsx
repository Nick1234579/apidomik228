import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "@/api/client";
import { Avatar } from "@/components/ui/Avatar";
import { usersApi } from "@/api/users";
import styles from "./OwnerBanner.module.css";

interface OwnerInfo {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  bio?: string;
}

export function OwnerBanner() {
  const navigate = useNavigate();

  const { data: owner } = useQuery<OwnerInfo>({
    queryKey: ["owner"],
    queryFn: () => api.get<OwnerInfo>("/users/owner"),
    staleTime: 60_000,
  });

  if (!owner) return null;

  const handleWriteToOwner = async () => {
    try {
      const { chatId } = await usersApi.getOrCreateDirect(owner.id);
      navigate(`/chat/${chatId}`);
    } catch {}
  };

  return (
    <div className={styles.banner}>
      <div className={styles.left}>
        <span className={styles.crown}>👑</span>
        <Avatar
          src={owner.avatarUrl}
          firstName={owner.firstName}
          lastName={owner.lastName}
          size="sm"
        />
        <div className={styles.text}>
          <span className={styles.title}>Администратор сообщества</span>
          <span className={styles.name}>{owner.firstName} {owner.lastName}</span>
        </div>
      </div>
      <button className={styles.btn} onClick={handleWriteToOwner}>
        ✉️ Написать
      </button>
    </div>
  );
}
