"use client";
import axiosInstance from "@/utils/api";
import { unwrapPaginatedList } from "@/types/api";
import { Edicao, EdicaoParams, GetEdicaoParams } from "@/models/edicao";

const baseUrl = "/event";
const instance = axiosInstance;

export const edicaoApi = {
  listEdicao: async (params?: string | GetEdicaoParams): Promise<Edicao[]> => {
    const queryParams =
      typeof params === "string" ? { search: params } : params;
    const { data } = await instance.get(`${baseUrl}`, {
      params: queryParams,
    });
    return unwrapPaginatedList<Edicao>(data);
  },

  getEdicaoById: async (idEdicao: string) => {
    const { data } = await instance.get(`${baseUrl}/${idEdicao}`);

    return data;
  },

  createEdicao: async (body: EdicaoParams) => {
    const { data } = await instance.post(
      `${baseUrl}/create-from-event-edition-form`,
      body,
    );

    return data;
  },

  updateEdicaoById: async (idEdicao: string, body: EdicaoParams) => {
    const { data } = await instance.put(
      `${baseUrl}/update-from-event-edition-form/${idEdicao}`,
      body,
    );

    return data;
  },

  setRegistrationOpen: async (idEdicao: string, registrationOpen: boolean) => {
    const { data } = await instance.patch(
      `${baseUrl}/registration-open/${idEdicao}`,
      { registrationOpen },
    );

    return data;
  },

  setEvaluationOpen: async (idEdicao: string, evaluationOpen: boolean) => {
    const { data } = await instance.patch(
      `${baseUrl}/evaluations-open/${idEdicao}`,
      { evaluationOpen },
    );

    return data;
  },

  updateEdicaoActivate: async (idEdicao: string) => {
    const { data } = await instance.patch(`${baseUrl}/active/${idEdicao}`);

    return data;
  },

  deleteEdicaoById: async (idEdicao: string) => {
    const { data } = await instance.delete(`${baseUrl}/${idEdicao}`);

    return data;
  },
};
