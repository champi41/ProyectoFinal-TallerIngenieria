import api from "./api";

export async function uploadProfileAsset(file) {
  const formData = new FormData();
  formData.append("file", file);

  const { data } = await api.post("/uploads/profile", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data;
}
